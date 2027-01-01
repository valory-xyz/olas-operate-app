import { BACKEND_URL, CONTENT_TYPE_JSON_UTF8 } from '@/constants';
import {
  CompletedOnboardRunsResponse,
  CreateFundingRunRequest,
  FundingRun,
  FundingRunSources,
} from '@/types/FundingRun';
import { parseApiError, parseSafeCreationError } from '@/utils/error';

const FUNDING_RUN_URL = `${BACKEND_URL}/funding_run`;

const handleResponse = async <T>(
  response: Response,
  fallbackMessage: string,
  parseError: (
    response: Response,
    fallbackMessage: string,
  ) => Promise<never> = parseApiError,
): Promise<T> =>
  response.ok ? response.json() : parseError(response, fallbackMessage);

const getSources = async (): Promise<FundingRunSources> =>
  fetch(`${FUNDING_RUN_URL}/sources`, {
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
  })
    .then((response) =>
      handleResponse<{ sources: FundingRunSources }>(
        response,
        'Failed to fetch funding sources',
      ),
    )
    .then(({ sources }) => sources);

/** The live run, a run completed moments ago, or `null`. */
const getActive = async (): Promise<FundingRun | null> =>
  fetch(`${FUNDING_RUN_URL}/active`, {
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
  }).then((response) =>
    handleResponse<FundingRun | null>(
      response,
      'Failed to fetch the active funding run',
    ),
  );

/** The latest `COMPLETED` onboard run of each given service that has one. */
const getCompletedOnboardRuns = async (
  serviceConfigIds: string[],
): Promise<CompletedOnboardRunsResponse> => {
  const params = new URLSearchParams(
    serviceConfigIds.map((id) => ['service_config_id', id]),
  );
  return fetch(`${FUNDING_RUN_URL}/completed_onboard?${params}`, {
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
  }).then((response) =>
    handleResponse<CompletedOnboardRunsResponse>(
      response,
      'Failed to fetch completed onboard funding runs',
    ),
  );
};

/** Polling pauses while a create is in flight, so a hung create must not hang forever. */
export const CREATE_TIMEOUT_MS = 60_000;
/** The middleware may still create the run after the client gives up, so a Retry before the next poll can 409. */
export const CREATE_TIMED_OUT =
  'The request timed out. Check the transfer before retrying.';

const create = async (
  request: CreateFundingRunRequest,
): Promise<FundingRun> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CREATE_TIMEOUT_MS);
  try {
    const response = await fetch(FUNDING_RUN_URL, {
      method: 'POST',
      headers: { ...CONTENT_TYPE_JSON_UTF8 },
      body: JSON.stringify(request),
      signal: controller.signal,
    });
    return await handleResponse<FundingRun>(
      response,
      'Failed to create the funding run',
      parseSafeCreationError,
    );
  } catch (error) {
    if (controller.signal.aborted) throw new Error(CREATE_TIMED_OUT);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
};

const refreshQuote = async (id: string): Promise<FundingRun> =>
  fetch(`${FUNDING_RUN_URL}/${id}/refresh_quote`, {
    method: 'POST',
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
    body: JSON.stringify({ force: true }),
  }).then((response) =>
    handleResponse<FundingRun>(response, 'Failed to refresh the quote'),
  );

/** A price stop goes on only with the amount the user accepted, in base units. */
const retry = async (
  id: string,
  acceptedAmount?: string,
): Promise<FundingRun> =>
  fetch(`${FUNDING_RUN_URL}/${id}/retry`, {
    method: 'POST',
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
    body: acceptedAmount
      ? JSON.stringify({ accepted_amount: acceptedAmount })
      : undefined,
  }).then((response) =>
    handleResponse<FundingRun>(response, 'Failed to retry the funding run'),
  );

const cancel = async (id: string): Promise<FundingRun> =>
  fetch(`${FUNDING_RUN_URL}/${id}`, {
    method: 'DELETE',
    headers: { ...CONTENT_TYPE_JSON_UTF8 },
  }).then((response) =>
    handleResponse<FundingRun>(response, 'Failed to cancel the funding run'),
  );

export const FundingRunService = {
  getSources,
  getActive,
  getCompletedOnboardRuns,
  create,
  refreshQuote,
  retry,
  cancel,
};
