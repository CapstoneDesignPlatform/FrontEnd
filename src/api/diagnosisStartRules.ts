import type { AnnouncementDetail } from "./clientAnnouncementsModel";

export function canStartDiagnosis(project: Pick<AnnouncementDetail, "status" | "progress_step" | "bids">) {
  return project.status === "CLOSED" && project.progress_step === 3
    && project.bids.filter(bid => bid.status === "SELECTED").length === 1;
}
