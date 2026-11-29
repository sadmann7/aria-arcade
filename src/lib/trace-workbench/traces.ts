import type { TokenInputValue } from "@ui-sdk/react/token-input";
import type { TreeItemData } from "@ui-sdk/react/tree";
import type { WaterfallData, WaterfallDataItem } from "@ui-sdk/react/waterfall";

export type DatasetKind = "otel" | "har";

export interface SpanPayload {
  attributes: Record<string, string | number | boolean>;
  headers: Record<string, string>;
  events: { timeMs: number; name: string; detail: string }[];
}

export interface TraceSpan {
  value: string;
  label: string;
  service: string;
  status: number;
  start: number;
  duration: number;
  protocol: string;
  payload: SpanPayload;
  children?: TraceSpan[];
}

export interface ParsedQuery {
  services: string[];
  statuses: string[];
  minLatencyMs: number | null;
  textTerms: string[];
}

export interface LogEntry {
  id: string;
  timestamp: string;
  level: "info" | "warn" | "error";
  service: string;
  spanId: string;
  message: string;
}

export const SERVICE_SUGGESTIONS = [
  { value: "api", label: "service:api", keywords: ["catalog", "backend"] },
  { value: "auth", label: "service:auth", keywords: ["session", "jwt"] },
  { value: "db", label: "service:db", keywords: ["postgres", "sql", "redis"] },
  {
    value: "payments",
    label: "service:payments",
    keywords: ["stripe", "billing"],
  },
  { value: "edge", label: "service:edge", keywords: ["gateway", "cdn"] },
];

export const STATUS_SUGGESTIONS = [
  { value: "5xx", label: "status:5xx", keywords: ["error", "500", "503"] },
  { value: "4xx", label: "status:4xx", keywords: ["client", "404", "429"] },
  { value: "2xx", label: "status:2xx", keywords: ["ok", "200"] },
];

export const LATENCY_SUGGESTIONS = [
  { value: "50", label: ">50ms", keywords: ["medium"] },
  { value: "200", label: ">200ms", keywords: ["slow"] },
  { value: "400", label: ">400ms", keywords: ["critical"] },
];

export const OTEL_SPANS: TraceSpan[] = [
  {
    value: "edge-checkout",
    label: "POST /v2/checkout",
    service: "edge",
    status: 200,
    start: 0,
    duration: 940,
    protocol: "HTTP/3",
    payload: {
      attributes: {
        "http.method": "POST",
        "http.route": "/v2/checkout",
        "cloud.region": "iad1",
        "trace.sampled": true,
      },
      headers: {
        "x-trace-id": "4bf92f3577b34da6",
        "content-type": "application/json",
        "x-edge-pop": "ewr-04",
      },
      events: [
        { timeMs: 4, name: "tls.handshake", detail: "TLS 1.3 resumed" },
        { timeMs: 936, name: "response.flushed", detail: "2.4 kB gzip" },
      ],
    },
    children: [
      {
        value: "auth-verify",
        label: "auth.verifySession",
        service: "auth",
        status: 200,
        start: 18,
        duration: 62,
        protocol: "gRPC",
        payload: {
          attributes: {
            "rpc.service": "AuthService",
            "auth.tenant": "org_arcade",
            "cache.hit": true,
          },
          headers: {
            "grpc-encoding": "gzip",
            authorization: "Bearer [redacted]",
          },
          events: [
            { timeMs: 28, name: "jwks.verified", detail: "RS256 kid=k4" },
          ],
        },
      },
      {
        value: "api-cart",
        label: "catalog.hydrateCart",
        service: "api",
        status: 200,
        start: 88,
        duration: 280,
        protocol: "HTTP/2",
        payload: {
          attributes: {
            "cart.items": 4,
            currency: "USD",
            "service.version": "2.14.0",
          },
          headers: {
            "x-request-id": "req_89a2c",
            "x-upstream": "api-pod-12",
          },
          events: [
            { timeMs: 95, name: "cart.loaded", detail: "4 SKUs resolved" },
          ],
        },
        children: [
          {
            value: "db-redis-cart",
            label: "redis.HGETALL cart:8841",
            service: "db",
            status: 200,
            start: 102,
            duration: 26,
            protocol: "RESP3",
            payload: {
              attributes: {
                "db.system": "redis",
                "db.operation": "HGETALL",
                "db.cache_hit": true,
              },
              headers: { "redis-node": "cache-02" },
              events: [
                { timeMs: 124, name: "reply.ok", detail: "1.1 kB payload" },
              ],
            },
          },
          {
            value: "db-pg-inventory",
            label: "postgres.SELECT inventory_locks",
            service: "db",
            status: 200,
            start: 136,
            duration: 218,
            protocol: "PostgreSQL",
            payload: {
              attributes: {
                "db.system": "postgresql",
                "db.rows_scanned": 14820,
                "db.index_used": false,
              },
              headers: { "pg-pool": "primary-rw" },
              events: [
                {
                  timeMs: 210,
                  name: "slow.seq_scan",
                  detail: "Sequential scan on inventory_locks",
                },
              ],
            },
          },
        ],
      },
      {
        value: "payments-charge",
        label: "payments.captureIntent",
        service: "payments",
        status: 503,
        start: 382,
        duration: 488,
        protocol: "HTTPS",
        payload: {
          attributes: {
            "payment.provider": "stripe",
            "payment.retries": 1,
            "error.code": "UPSTREAM_TIMEOUT",
          },
          headers: {
            "idempotency-key": "idem_9914b",
            "retry-after": "1",
          },
          events: [
            {
              timeMs: 632,
              name: "exception",
              detail: "503 upstream gateway timeout after 250ms",
            },
            {
              timeMs: 650,
              name: "retry.scheduled",
              detail: "Failover to secondary processor",
            },
          ],
        },
        children: [
          {
            value: "payments-primary",
            label: "stripe.charges.create (attempt 1)",
            service: "payments",
            status: 503,
            start: 392,
            duration: 248,
            protocol: "HTTPS",
            payload: {
              attributes: {
                "http.status_code": 503,
                "net.peer.name": "api.stripe.com",
                attempt: 1,
              },
              headers: { "x-stripe-region": "us-east" },
              events: [
                { timeMs: 640, name: "socket.timeout", detail: "ETIMEDOUT" },
              ],
            },
          },
          {
            value: "payments-fallback",
            label: "stripe.charges.create (retry 2)",
            service: "payments",
            status: 200,
            start: 652,
            duration: 208,
            protocol: "HTTPS",
            payload: {
              attributes: {
                "http.status_code": 200,
                "net.peer.name": "api-eu.stripe.com",
                attempt: 2,
              },
              headers: { "x-stripe-region": "eu-west" },
              events: [
                { timeMs: 856, name: "charge.captured", detail: "ch_3Q8x9" },
              ],
            },
          },
        ],
      },
      {
        value: "api-receipt",
        label: "api.enqueueReceipt",
        service: "api",
        status: 200,
        start: 880,
        duration: 46,
        protocol: "AMQP",
        payload: {
          attributes: {
            "messaging.system": "rabbitmq",
            "messaging.destination": "receipts.email",
          },
          headers: { "x-queue-priority": "high" },
          events: [{ timeMs: 920, name: "message.acked", detail: "msg_4421" }],
        },
      },
    ],
  },
];

export const HAR_SPANS: TraceSpan[] = [
  {
    value: "har-doc",
    label: "GET /studio",
    service: "edge",
    status: 200,
    start: 0,
    duration: 164,
    protocol: "h3",
    payload: {
      attributes: {
        "resource.type": "document",
        "transfer.bytes": 18420,
        "ttfb.ms": 92,
      },
      headers: {
        "cache-control": "private, no-cache",
        "content-encoding": "br",
      },
      events: [
        { timeMs: 92, name: "firstByte", detail: "Edge HTML stream started" },
      ],
    },
    children: [
      {
        value: "har-css",
        label: "GET /_next/static/studio.css",
        service: "edge",
        status: 200,
        start: 170,
        duration: 68,
        protocol: "h3",
        payload: {
          attributes: {
            "resource.type": "stylesheet",
            "transfer.bytes": 12400,
          },
          headers: { "cache-control": "public, max-age=31536000, immutable" },
          events: [{ timeMs: 238, name: "cssom.ready", detail: "482 rules" }],
        },
      },
      {
        value: "har-bundle",
        label: "GET /_next/static/runtime.js",
        service: "edge",
        status: 200,
        start: 176,
        duration: 312,
        protocol: "h3",
        payload: {
          attributes: {
            "resource.type": "script",
            "transfer.bytes": 146800,
            "parse.ms": 48,
          },
          headers: { "content-type": "application/javascript" },
          events: [
            {
              timeMs: 488,
              name: "script.evaluated",
              detail: "Hydration ready",
            },
          ],
        },
      },
      {
        value: "har-session",
        label: "GET /api/session",
        service: "auth",
        status: 200,
        start: 310,
        duration: 95,
        protocol: "h2",
        payload: {
          attributes: {
            "resource.type": "fetch",
            "transfer.bytes": 620,
          },
          headers: { "x-session-state": "active" },
          events: [{ timeMs: 405, name: "json.parsed", detail: "User loaded" }],
        },
      },
      {
        value: "har-recs",
        label: "GET /api/recommendations",
        service: "api",
        status: 500,
        start: 412,
        duration: 386,
        protocol: "h2",
        payload: {
          attributes: {
            "resource.type": "fetch",
            "http.status_code": 500,
            "error.message": "Vector index cold start failed",
          },
          headers: { "x-error-id": "err_7710a" },
          events: [
            {
              timeMs: 798,
              name: "fetch.error",
              detail: "500 Internal Server Error",
            },
          ],
        },
      },
    ],
  },
];

export const INITIAL_LOGS: LogEntry[] = [
  {
    id: "log-1",
    timestamp: "12:04:11.004",
    level: "info",
    service: "edge",
    spanId: "edge-checkout",
    message: "POST /v2/checkout accepted (trace 4bf92f35)",
  },
  {
    id: "log-2",
    timestamp: "12:04:11.046",
    level: "info",
    service: "auth",
    spanId: "auth-verify",
    message: "Session verified for org_arcade via cached JWKS",
  },
  {
    id: "log-3",
    timestamp: "12:04:11.210",
    level: "warn",
    service: "db",
    spanId: "db-pg-inventory",
    message: "Sequential scan on inventory_locks (14,820 rows, 218ms)",
  },
  {
    id: "log-4",
    timestamp: "12:04:11.640",
    level: "error",
    service: "payments",
    spanId: "payments-primary",
    message: "503 upstream gateway timeout from api.stripe.com (248ms)",
  },
  {
    id: "log-5",
    timestamp: "12:04:11.856",
    level: "info",
    service: "payments",
    spanId: "payments-fallback",
    message: "Retry succeeded on eu-west processor (charge ch_3Q8x9)",
  },
];

const STREAM_TEMPLATES: Omit<LogEntry, "id" | "timestamp">[] = [
  {
    level: "info",
    service: "edge",
    spanId: "edge-checkout",
    message: "HTTP/3 connection pooled at pop ewr-04",
  },
  {
    level: "warn",
    service: "db",
    spanId: "db-pg-inventory",
    message: "Replica lag crossed 140ms threshold on primary-rw",
  },
  {
    level: "error",
    service: "api",
    spanId: "har-recs",
    message: "500 recommendation fallback triggered for cold vector shard",
  },
  {
    level: "info",
    service: "auth",
    spanId: "auth-verify",
    message: "Token introspection cache hit ratio at 99.4%",
  },
  {
    level: "error",
    service: "payments",
    spanId: "payments-charge",
    message: "503 circuit breaker half-open probe detected elevated latency",
  },
];

export function createLogEntry(sequence: number, forceError = false): LogEntry {
  const pool = forceError
    ? STREAM_TEMPLATES.filter((item) => item.level === "error")
    : STREAM_TEMPLATES;
  const template = pool[sequence % pool.length] ?? STREAM_TEMPLATES[0];
  const ms = String((sequence * 137) % 1000).padStart(3, "0");
  const sec = String(12 + (sequence % 45)).padStart(2, "0");
  return {
    id: `log-stream-${sequence}`,
    timestamp: `12:04:${sec}.${ms}`,
    level: template?.level ?? "info",
    service: template?.service ?? "api",
    spanId: template?.spanId ?? "edge-checkout",
    message: template?.message ?? "Trace heartbeat",
  };
}

export function parseFilterQuery(value: TokenInputValue): ParsedQuery {
  const services: string[] = [];
  const statuses: string[] = [];
  let minLatencyMs: number | null = null;
  const textTerms: string[] = [];

  for (const segment of value) {
    if (typeof segment !== "string") {
      if (segment.type === "service") {
        services.push(segment.value.toLowerCase());
      } else if (segment.type === "status") {
        statuses.push(segment.value.toLowerCase());
      } else if (segment.type === "latency") {
        const parsed = Number.parseInt(segment.value, 10);
        if (Number.isFinite(parsed)) {
          minLatencyMs = Math.max(minLatencyMs ?? 0, parsed);
        }
      }
      continue;
    }

    const words = segment.trim().split(/\s+/).filter(Boolean);
    for (const raw of words) {
      const lower = raw.toLowerCase();
      if (lower.startsWith("service:")) {
        const svc = lower.slice("service:".length);
        if (svc) services.push(svc);
      } else if (lower.startsWith("status:")) {
        const st = lower.slice("status:".length);
        if (st) statuses.push(st);
      } else if (/^>\d+(?:ms)?$/.test(lower)) {
        const parsed = Number.parseInt(lower.replace(/[>ms]/g, ""), 10);
        if (Number.isFinite(parsed)) {
          minLatencyMs = Math.max(minLatencyMs ?? 0, parsed);
        }
      } else if (!/^[@#>]/.test(lower)) {
        textTerms.push(lower);
      }
    }
  }

  return { services, statuses, minLatencyMs, textTerms };
}

function statusMatches(status: number, filter: string): boolean {
  if (filter.endsWith("xx")) {
    const century = Number.parseInt(filter[0] ?? "", 10);
    return Math.floor(status / 100) === century;
  }
  return String(status) === filter;
}

function spanMatchesQuery(span: TraceSpan, query: ParsedQuery): boolean {
  if (
    query.services.length > 0 &&
    !query.services.some((svc) => span.service.toLowerCase().includes(svc))
  ) {
    return false;
  }
  if (
    query.statuses.length > 0 &&
    !query.statuses.some((st) => statusMatches(span.status, st))
  ) {
    return false;
  }
  if (query.minLatencyMs !== null && span.duration < query.minLatencyMs) {
    return false;
  }
  if (query.textTerms.length > 0) {
    const haystack =
      `${span.label} ${span.service} ${span.protocol} ${span.status}`.toLowerCase();
    if (!query.textTerms.every((term) => haystack.includes(term))) {
      return false;
    }
  }
  return true;
}

export function filterSpans(
  spans: TraceSpan[],
  query: ParsedQuery,
): TraceSpan[] {
  const hasFilter =
    query.services.length > 0 ||
    query.statuses.length > 0 ||
    query.minLatencyMs !== null ||
    query.textTerms.length > 0;
  if (!hasFilter) return spans;

  const matched: TraceSpan[] = [];
  for (const span of spans) {
    const filteredChildren = span.children
      ? filterSpans(span.children, query)
      : [];
    const selfMatch = spanMatchesQuery(span, query);
    if (selfMatch || filteredChildren.length > 0) {
      matched.push({
        ...span,
        children: filteredChildren.length > 0 ? filteredChildren : undefined,
      });
    }
  }
  return matched;
}

export function flattenSpans(spans: TraceSpan[]): TraceSpan[] {
  const all: TraceSpan[] = [];
  for (const span of spans) {
    all.push(span);
    if (span.children) {
      all.push(...flattenSpans(span.children));
    }
  }
  return all;
}

export function toWaterfallData(spans: TraceSpan[]): WaterfallData {
  return spans.map((span): WaterfallDataItem => ({
    value: span.value,
    label: span.label,
    start: span.start,
    duration: span.duration,
    children: span.children ? toWaterfallData(span.children) : undefined,
  }));
}

export function payloadToTree(span: TraceSpan): {
  items: TreeItemData[];
  details: Record<string, string>;
} {
  const details: Record<string, string> = {};
  const attributeChildren: TreeItemData[] = Object.entries(
    span.payload.attributes,
  ).map(([key, val]) => {
    const nodeId = `attr:${key}`;
    details[nodeId] = `${key} = ${String(val)}`;
    return { value: nodeId, label: `${key}: ${String(val)}` };
  });

  const headerChildren: TreeItemData[] = Object.entries(
    span.payload.headers,
  ).map(([key, val]) => {
    const nodeId = `hdr:${key}`;
    details[nodeId] = `${key}: ${val}`;
    return { value: nodeId, label: `${key}: ${val}` };
  });

  const eventChildren: TreeItemData[] = span.payload.events.map(
    (event, index) => {
      const nodeId = `evt:${index}`;
      details[nodeId] = `@${event.timeMs}ms ${event.name} — ${event.detail}`;
      return { value: nodeId, label: `${event.timeMs}ms · ${event.name}` };
    },
  );

  details["group:attributes"] = `${attributeChildren.length} span attributes`;
  details["group:headers"] = `${headerChildren.length} transport headers`;
  details["group:events"] = `${eventChildren.length} timeline events`;

  const items: TreeItemData[] = [
    {
      value: "group:attributes",
      label: `Attributes (${attributeChildren.length})`,
      children: attributeChildren,
    },
    {
      value: "group:headers",
      label: `Headers (${headerChildren.length})`,
      children: headerChildren,
    },
    {
      value: "group:events",
      label: `Events (${eventChildren.length})`,
      children: eventChildren,
    },
  ];

  return { items, details };
}
