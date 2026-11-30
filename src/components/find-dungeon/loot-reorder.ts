import {
  type ChangeDetails,
  createChange,
  createController,
  createTreeReorder,
  definePrimitive,
  type TreePlace,
  type TreeReorder,
  type TreeReorderDraft,
  treeReorderMessage,
  type TreeReorderReason,
  type TreeReorderRow,
} from "@ui-sdk/core";

import {
  BRANCH_ROOM_LOOT,
  BRANCH_SATCHEL,
  normalizeLootRows,
} from "@/lib/find-dungeon/dungeon";

export type LootReorderChangeDetails = ChangeDetails<TreeReorderReason> & {
  key: string;
  silent: () => void;
} & TreePlace;

export interface LootReorderController {
  reorder: TreeReorder;
  keydown: (event: KeyboardEvent, key: string) => boolean;
  clearGrabSilently: () => void;
  move: (key: string, before: string | null, depth: number) => boolean;
  lootToSatchel: (key: string) => boolean;
  returnToFloor: (key: string) => boolean;
}

interface LootReorderOptions {
  rows?: TreeReorderRow[];
  onRowsChange?: (
    rows: TreeReorderRow[],
    details: LootReorderChangeDetails,
  ) => void;
  disabledKeys?: string[];
  labels?: Record<string, string>;
  controller?: LootReorderController;
}

interface LootReorderState {
  rows: TreeReorderRow[];
  moving: TreeReorderDraft | null;
}

interface LootReorderRootState {
  rows: TreeReorderRow[];
  movingKey: string | null;
  isDragging: boolean;
  api: LootReorderController;
}

function sameRows(
  first: readonly TreeReorderRow[],
  second: readonly TreeReorderRow[],
) {
  if (first.length !== second.length) return false;
  for (let index = 0; index < first.length; index++) {
    if (
      first[index]?.key !== second[index]?.key ||
      first[index]?.depth !== second[index]?.depth
    ) {
      return false;
    }
  }
  return true;
}

export function createLootReorderController() {
  return createController<LootReorderController>();
}

export const lootReorder = definePrimitive({
  name: "loot-reorder",
  options: {
    rows: "value",
    onRowsChange: "callback",
    disabledKeys: "value",
    labels: "value",
    controller: "value",
  },
  controlled: ["rows"],
  state: (options: LootReorderOptions): LootReorderState => ({
    rows: options.rows ?? [],
    moving: null,
  }),
  sync: (options): Partial<LootReorderState> =>
    options.rows !== undefined ? { rows: options.rows } : {},
  api: (context) => {
    const change = createChange(context);
    let isOutcomeSilenced = false;

    const reorder = createTreeReorder(context, {
      key: "rows",
      draft: "moving",
      set: (value, details) => {
        isOutcomeSilenced = false;
        return change("rows", value, {
          ...details,
          silent: () => {
            isOutcomeSilenced = true;
          },
        });
      },
      indent: () => 18,
      maxDepth: () => 1,
      disabled: (key) => context.options().disabledKeys?.includes(key) ?? false,
      label: (key) => context.options().labels?.[key],
      message: (info) => {
        if (
          (info.type === "drop" || info.type === "cancel") &&
          isOutcomeSilenced
        ) {
          isOutcomeSilenced = false;
          return "";
        }
        if (info.type === "grab" || info.type === "move") {
          isOutcomeSilenced = false;
        }
        if (
          info.type === "move" &&
          (info.level === 1 || info.parent === undefined)
        ) {
          return "";
        }
        return treeReorderMessage(info);
      },
      preview: true,
    });

    const unsubscribe = context.store.subscribe(() => {
      const { moving } = context.store.get();
      if (!moving) return;
      const clamped = normalizeLootRows(moving.rows);
      if (!sameRows(moving.rows, clamped)) {
        context.store.set({ moving: { ...moving, rows: clamped } });
      }
    });
    context.onDestroy(unsubscribe);

    function clearGrabSilently() {
      if (!context.store.get().moving) return;
      isOutcomeSilenced = true;
      try {
        reorder.cancel();
      } finally {
        isOutcomeSilenced = false;
      }
    }

    function runImperativeMove(
      key: string,
      before: string | null,
      depth: number,
    ) {
      clearGrabSilently();
      try {
        return reorder.move(key, before, depth);
      } finally {
        isOutcomeSilenced = false;
      }
    }

    const controllerApi: LootReorderController = {
      reorder,
      clearGrabSilently,
      keydown: (event, key) => {
        const { moving } = context.store.get();
        if (moving && !moving.pointer) {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            return true;
          }
          const isFirstLootSlot =
            moving.rows[0]?.key === BRANCH_ROOM_LOOT &&
            moving.rows[1]?.key === moving.key;
          if (event.key === "ArrowUp" && isFirstLootSlot) {
            return true;
          }
          if (event.key === "Home") {
            if (isFirstLootSlot) return true;
            reorder.place(1, 1);
            return true;
          }
        }
        return reorder.keydown(event, key);
      },
      move: (key, before, depth) => runImperativeMove(key, before, depth),
      lootToSatchel: (key) => runImperativeMove(key, null, 1),
      returnToFloor: (key) => runImperativeMove(key, BRANCH_SATCHEL, 1),
    };
    return controllerApi;
  },
  slots: (slot) => ({
    root: slot<object, LootReorderRootState>({
      state: (state, { api }) => ({
        rows: api.reorder.rows(state),
        movingKey: state.moving?.key ?? null,
        isDragging: state.moving?.pointer ?? false,
        api,
      }),
    }),
  }),
  agent: {
    actions: ["lootToSatchel", "returnToFloor", "move"],
  },
});
