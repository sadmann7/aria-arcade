import { commentStyle, noLowValueComments } from "./comment-style.ts";

export default {
  meta: { name: "ui-arcade" },
  rules: {
    "comment-style": commentStyle,
    "no-low-value-comments": noLowValueComments,
  },
};
