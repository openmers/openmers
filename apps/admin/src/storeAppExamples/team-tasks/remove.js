export default (key, { store }) => store("records.remove", { type: "task", key })
