const en = {
  title: "Team tasks",
  what: "New task",
  example: "Call the courier",
  add: "Add",
  none: "Nothing to do",
  hint: "Write the first task above. Everyone who works in the shop sees it.",
  open: "To do",
  done: "Done",
  addedBy: "Added by",
  doneBy: "Done by",
  remove: "Delete",
}

const tr: typeof en = {
  title: "Ekip görevleri",
  what: "Yeni görev",
  example: "Kargo firmasını ara",
  add: "Ekle",
  none: "Yapılacak bir şey yok",
  hint: "İlk görevi yukarıya yazın. Mağazada çalışan herkes görür.",
  open: "Yapılacak",
  done: "Tamamlanan",
  addedBy: "Ekleyen:",
  doneBy: "Tamamlayan:",
  remove: "Sil",
}

export const wordsOf = (lang: string) => (lang === "tr" ? tr : en)
