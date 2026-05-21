import { satoriFetch } from "./http";
import type { IdentityEventsResponse, IdentityResponse } from "../types/qa";

export const Satori = {
  getIdentityEvents(identityId: string): Promise<IdentityEventsResponse> {
    return satoriFetch(`/v1/console/identity/${encodeURIComponent(identityId)}/event`)
  },

  getIdentity(identityId: string): Promise<IdentityResponse> {
    return satoriFetch(`/v1/console/identity/${encodeURIComponent(identityId)}`)
  },
};
