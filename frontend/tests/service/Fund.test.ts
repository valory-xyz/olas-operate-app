import { AddressZero } from '../../constants/address';
import { MiddlewareChainMap } from '../../constants/chains';
import { CONTENT_TYPE_JSON_UTF8 } from '../../constants/headers';
import { BACKEND_URL_V2 } from '../../constants/urls';
import { FundService } from '../../service/Fund';
import {
  DEFAULT_SAFE_ADDRESS,
  DEFAULT_SERVICE_CONFIG_ID,
  makeTransferResult,
} from '../helpers/factories';
import { makeJsonResponse } from '../helpers/response';

describe('FundService', () => {
  it('posts the funds and answers with the transfer result', async () => {
    const reply = makeTransferResult();
    const fetchSpy = jest.fn().mockResolvedValue(makeJsonResponse(reply));
    global.fetch = fetchSpy;
    const funds = {
      [MiddlewareChainMap.GNOSIS]: {
        [DEFAULT_SAFE_ADDRESS]: { [AddressZero]: '1000000000000000000' },
      },
    };

    await expect(
      FundService.fundAgent({
        funds,
        serviceConfigId: DEFAULT_SERVICE_CONFIG_ID,
        requested: [],
      }),
    ).resolves.toEqual(reply);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      `${BACKEND_URL_V2}/service/${DEFAULT_SERVICE_CONFIG_ID}/fund`,
      {
        method: 'POST',
        headers: { ...CONTENT_TYPE_JSON_UTF8 },
        body: JSON.stringify(funds),
      },
    );
  });
});
