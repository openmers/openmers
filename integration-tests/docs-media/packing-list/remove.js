export default ({ data }, { store }) => store("records.remove", { type: "task", key: data.order })
