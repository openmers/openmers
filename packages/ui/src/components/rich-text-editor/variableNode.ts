import { mergeAttributes, Node } from "@tiptap/core"

/** One `{{variable}}` in the text: a block that is moved and deleted as one. See `variableChips`. */
export const VariableNode = Node.create({
  name: "variable",
  group: "inline",
  inline: true,
  atom: true,

  addAttributes() {
    return {
      name: {
        parseHTML: (element) => element.getAttribute("data-variable"),
        renderHTML: ({ name }) => ({ "data-variable": name }),
      },
      label: {
        parseHTML: (element) => element.textContent,
        renderHTML: () => ({}),
      },
    }
  },

  parseHTML() {
    return [{ tag: "span[data-variable]" }]
  },

  renderHTML({ node, HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), node.attrs.label]
  },

  renderText({ node }) {
    return `{{${node.attrs.name}}}`
  },
})
