// happy-dom 默认文档没有 doctype，KaTeX 会判定为 quirks mode 而拒绝渲染
if (document.compatMode !== "CSS1Compat") {
  Object.defineProperty(document, "compatMode", { value: "CSS1Compat", configurable: true });
}
