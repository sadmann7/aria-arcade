import { commentStyle, noLowValueComments } from "./comment-style.ts";

export default {
  meta: { name: "ui-combo" },
  rules: {
    "comment-style": commentStyle,
    "no-low-value-comments": noLowValueComments,
  },
};
