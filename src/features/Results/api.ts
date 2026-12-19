import api from '../../api';

export type ElectionResultStatus = 'pending' | 'verified' | 'rejected';

export interface ElectionResultPhoto {
  id: number;
  mime_type: string;
  size_bytes: number;
  url: string;
}

export interface Party {
  id: number;
  name: string;
  short_code: string;
  is_active?: boolean;
}

export interface PartyVote {
  party_id: number;
  name: string;
  short_code: string;
  votes: number;
}

export interface BallotResponse {
  election_schedule_id: number | null;
  parties: Party[];
}

export interface ElectionResultTotals {
  accredited_voters: number | null;
  total_valid_votes: number | null;
  rejected_ballots: number | null;
  total_votes_cast: number | null;
}

export interface ElectionResult {
  id: number;
  uuid: string;
  status: ElectionResultStatus;
  captured_at: string;
  latitude: number | null;
  longitude: number | null;
  accuracy_m: number | null;
  polling_unit_id: number;
  polling_unit?: {
    id: number;
    pu_code: string;
    name: string;
    ward_name?: string | null;
    lga_id?: number | null;
    lga_name?: string | null;
  };
  election_schedule?: {
    id: number;
    title?: string | null;
    starts_at?: string | null;
    election_name?: string | null;
    election_type?: string | null;
  } | null;
  submitter?: {
    id: number;
    name: string;
    email: string;
    user_code: string | null;
    role_type: string | null;
  };
  photos?: ElectionResultPhoto[];
  party_votes?: PartyVote[];
  totals: ElectionResultTotals;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
}

export interface ResultsSummary {
  totals: {
    accredited_voters: number;
    total_valid_votes: number;
    rejected_ballots: number;
    total_votes_cast: number;
  };
  party_totals?: PartyVote[];
  counts: {
    total: number;
    pending: number;
    verified: number;
    rejected: number;
  };
}

export interface ResultsListResponse {
  data: ElectionResult[];
  meta?: ResultsSummary;
}

export interface VerifyResultPayload {
  review_note?: string;
}

export interface BallotPartyIdsResponse {
  election_schedule_id: number;
  party_ids: number[];
}

export const electionResultsAPI = {
  submit: (form: FormData): Promise<{ data: ElectionResult }> =>
    api.post('/election-results', form, { headers: { 'Content-Type': 'multipart/form-data' } }),
  mine: (): Promise<{ data: ElectionResult[] }> =>
    api.get('/election-results/mine'),
  list: (params?: { status?: ElectionResultStatus; election_schedule_id?: number }): Promise<ResultsListResponse> =>
    api.get('/election-results', { params }),
  photoBlob: (url: string): Promise<Blob> =>
    api.get(url, { responseType: 'blob' }),
  ballot: (assignmentId: number): Promise<{ data: BallotResponse }> =>
    api.get('/election-results/ballot', { params: { assignment_id: assignmentId } }),
  verify: (id: number, body: VerifyResultPayload): Promise<{ data: ElectionResult }> =>
    api.post(`/election-results/${id}/verify`, body),
  reject: (id: number, review_note: string): Promise<{ data: ElectionResult }> =>
    api.post(`/election-results/${id}/reject`, { review_note }),
};

export const electionBallotAPI = {
  parties: (): Promise<{ data: Party[] }> =>
    api.get('/elections/parties'),
  show: (scheduleId: number): Promise<{ data: BallotPartyIdsResponse }> =>
    api.get(`/elections/schedules/${scheduleId}/ballot`),
  update: (scheduleId: number, partyIds: number[]): Promise<{ data: BallotPartyIdsResponse }> =>
    api.put(`/elections/schedules/${scheduleId}/ballot`, { party_ids: partyIds }),
};

export const emptyTotals = (): ElectionResultTotals => ({
  accredited_voters: null,
  total_valid_votes: null,
  rejected_ballots: null,
  total_votes_cast: null,
});
