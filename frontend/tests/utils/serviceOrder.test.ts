import { MiddlewareChainMap } from '../../constants/chains';
import { MiddlewareServiceResponse } from '../../types';
import { sortServicesAsSidebar } from '../../utils/serviceOrder';
import {
  makeConnectService,
  makeMiddlewareService,
  SERVICE_PUBLIC_ID_MAP,
} from '../helpers/factories';

/* eslint-disable @typescript-eslint/no-var-requires */
jest.mock('../../config/agents', () => {
  const {
    EvmChainIdMap,
    MiddlewareChainMap: chains,
  } = require('../../constants');
  const {
    CONNECT_SERVICE_PUBLIC_ID,
    SERVICE_PUBLIC_ID_MAP: ids,
  } = require('../helpers/factories');
  return {
    ACTIVE_AGENTS: [
      [
        'modius',
        {
          servicePublicId: ids.OPTIMUS,
          middlewareHomeChainId: chains.MODE,
          isUnderConstruction: true,
        },
      ],
      [
        'trader',
        {
          servicePublicId: ids.TRADER,
          middlewareHomeChainId: chains.GNOSIS,
        },
      ],
      [
        'connect',
        {
          servicePublicId: CONNECT_SERVICE_PUBLIC_ID,
          middlewareHomeChainId: chains.GNOSIS,
          supportedChains: [
            EvmChainIdMap.Gnosis,
            EvmChainIdMap.Polygon,
            EvmChainIdMap.Robinhood,
          ],
        },
      ],
      [
        'memeooorr',
        {
          servicePublicId: ids.MEMOOORR,
          middlewareHomeChainId: chains.BASE,
          isUnderConstruction: true,
        },
      ],
    ],
  };
});
jest.mock(
  '../../service/Services',
  () => require('../mocks/servicesService').servicesServiceMock,
);
/* eslint-enable @typescript-eslint/no-var-requires */

const createdAt = (block: number) => ({ hash_history: { [block]: 'hash' } });

const ids = (services: MiddlewareServiceResponse[]) =>
  services.map((service) => service.service_config_id);

const modius = makeMiddlewareService(MiddlewareChainMap.MODE, {
  service_public_id: SERVICE_PUBLIC_ID_MAP.OPTIMUS,
  service_config_id: 'sc-modius',
  ...createdAt(1),
});
const trader = makeMiddlewareService(MiddlewareChainMap.GNOSIS, {
  service_config_id: 'sc-trader',
  ...createdAt(5),
});
const connectPolygon = makeConnectService(MiddlewareChainMap.POLYGON, {
  service_config_id: 'sc-connect-polygon',
  ...createdAt(3),
});
const connectRobinhood = makeConnectService(MiddlewareChainMap.ROBINHOOD, {
  service_config_id: 'sc-connect-robinhood',
  ...createdAt(2),
});

describe('sortServicesAsSidebar', () => {
  it('returns an empty list for no services', () => {
    expect(sortServicesAsSidebar([], [])).toEqual([]);
  });

  it('orders agents by config, under-construction last, instances by creation time', () => {
    const sorted = sortServicesAsSidebar(
      [connectPolygon, modius, trader, connectRobinhood],
      [],
    );

    expect(ids(sorted)).toEqual([
      'sc-trader',
      'sc-connect-robinhood',
      'sc-connect-polygon',
      'sc-modius',
    ]);
  });

  it('orders under-construction agents by config, not creation time', () => {
    const memeooorr = makeMiddlewareService(MiddlewareChainMap.BASE, {
      service_public_id: SERVICE_PUBLIC_ID_MAP.MEMOOORR,
      service_config_id: 'sc-memeooorr',
      ...createdAt(0),
    });

    const sorted = sortServicesAsSidebar([memeooorr, modius, trader], []);

    expect(ids(sorted)).toEqual(['sc-trader', 'sc-modius', 'sc-memeooorr']);
  });

  it('puts archived instances after all others', () => {
    const sorted = sortServicesAsSidebar(
      [connectPolygon, modius, trader, connectRobinhood],
      ['sc-trader'],
    );

    expect(ids(sorted)).toEqual([
      'sc-connect-robinhood',
      'sc-connect-polygon',
      'sc-modius',
      'sc-trader',
    ]);
  });

  it('puts services matching no agent after matched ones', () => {
    const unknown = makeMiddlewareService(MiddlewareChainMap.BASE, {
      service_public_id: 'someone/unknown:0.1.0',
      service_config_id: 'sc-unknown',
      ...createdAt(0),
    });

    const sorted = sortServicesAsSidebar([unknown, modius], []);

    expect(ids(sorted)).toEqual(['sc-modius', 'sc-unknown']);
  });

  it('does not mutate its input', () => {
    const services = [connectPolygon, trader];

    sortServicesAsSidebar(services, []);

    expect(ids(services)).toEqual(['sc-connect-polygon', 'sc-trader']);
  });
});
