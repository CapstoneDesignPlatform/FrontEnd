import { mapJobPostDetailDtoToVM } from './expertMappers';
import type { JobPostDetailResponseDto } from '../types/expert';
import { apiClient } from './apiClient';
import { requireSelectedJob } from './selectedJobModel';

export async function getSelectedJob(code: string) {
  if (!code.trim()) throw new Error('의뢰 코드가 필요합니다.');
  const path = encodeURIComponent(code);
  const job = await apiClient.get<JobPostDetailResponseDto>(`/expert/job-posts/${path}`);
  const { finalAmount, progressStep, ...ownBid } = requireSelectedJob(job, code);
  return { job: mapJobPostDetailDtoToVM(job), status: job.status, ownBid, finalAmount, progressStep };
}
