export const monthlyPostStates = Object.freeze({
  new: Object.freeze({ key: "new", className: "is-new", symbol: "!", label: "Nouvelle proposition" }),
  editing: Object.freeze({ key: "editing", className: "is-editing", symbol: "✎", label: "En cours d’édition" }),
  ready: Object.freeze({ key: "ready", className: "is-ready", symbol: "✓", label: "Publié ou programmé" })
});

function hasEditorialComment(comments) {
  return Array.isArray(comments) && comments.some((row) => (
    row
    && String(row.comment || "").trim().length > 0
  ));
}

function hasMediaProgress(mediaDecision) {
  if (!mediaDecision || typeof mediaDecision !== "object") return false;
  return mediaDecision.communications?.status === "selected"
    || mediaDecision.direction?.status === "selected"
    || mediaDecision.override?.active === true
    || (mediaDecision.agreement?.status && mediaDecision.agreement.status !== "none");
}

export function classifyMonthlyPostState({
  workflowStage = "proposal",
  comments = [],
  scheduleStatus = "pending",
  editorialDecision = "undecided",
  mediaDecision = null,
  completionOverride = null
} = {}) {
  const stage = String(workflowStage || "proposal").trim().toLowerCase();
  if (completionOverride?.active === true) return {...monthlyPostStates.ready, label:"Clôture forcée"};
  if (["scheduled", "published"].includes(stage)) return monthlyPostStates.ready;

  const status = String(scheduleStatus || "pending").trim().toLowerCase();
  const decision = String(editorialDecision || "undecided").trim().toLowerCase();
  const workHasStarted = (stage && stage !== "proposal")
    || hasEditorialComment(comments)
    || (status && !["pending", "deleted"].includes(status))
    || (decision && decision !== "undecided")
    || hasMediaProgress(mediaDecision);

  return workHasStarted ? monthlyPostStates.editing : monthlyPostStates.new;
}

const monthlySnapshotThemes = {
  education: { symbol:"▣", color:"#227c9d" },
  humanite: { symbol:"♥", color:"#d46a57" },
  interaction: { symbol:"◆", color:"#7a67ad" },
  nature: { symbol:"❧", color:"#3d8b66" },
  prevention: { symbol:"✓", color:"#c47a24" },
  patrimoine: { symbol:"⌛", color:"#8b6a45" },
  actualite: { symbol:"●", color:"#b95353" },
  science: { symbol:"✦", color:"#268a91" },
  communaute: { symbol:"◎", color:"#b85d83" },
  creatif: { symbol:"✎", color:"#8466a8" },
  coulisses: { symbol:"◫", color:"#537384" },
  humour: { symbol:"☀", color:"#aa7a16" }
};

export function monthlySnapshotTheme(value) {
  const key = String(value || "Thème")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr-CA")
    .replace(/[^a-z]/g, "");
  return monthlySnapshotThemes[key] || { symbol:"●", color:"#527783" };
}
