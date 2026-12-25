import {
  declaredEnvNames,
  undeclaredEnvNames,
} from '../../../scripts/js/template_env';

// A parsed service.yaml: the service document, then its override documents.
const DOCUMENTS: unknown[] = [
  { name: 'agent', ignored: '${FIRST_DOC_ONLY:str:}' },
  {
    public_id: 'valory/ledger:0.19.0',
    config: {
      ledger_apis: {
        base: {
          address: '${BASE_LEDGER_RPC:str:https://base.llamarpc.com}',
          chain_id: '${BASE_CHAIN_ID:int:8453}',
        },
      },
    },
  },
  {
    public_id: 'valory/configs:0.19.0',
    config: {
      STORE_PATH: '${STORE_PATH:str:}',
      NESTED: ['${IN_A_LIST:list:[]}'],
      EMBEDDED: 'prefix-${NOT_WHOLE_VALUE:str:}',
      SUFFIXED: '${TAILED:str:x}-tail',
      UNNAMED: '${str:default}',
      NUMBER: 8453,
      EMPTY: null,
    },
  },
];

describe('declaredEnvNames', () => {
  it('collects whole-value placeholders from the override documents only', () => {
    expect([...declaredEnvNames(DOCUMENTS)].sort()).toEqual([
      'BASE_CHAIN_ID',
      'BASE_LEDGER_RPC',
      'IN_A_LIST',
      'STORE_PATH',
    ]);
  });

  it('declares nothing when there are no override documents', () => {
    expect(declaredEnvNames([{ name: '${STORE_PATH:str:}' }]).size).toBe(0);
  });
});

describe('undeclaredEnvNames', () => {
  it('names, sorted, each template variable the package does not declare', () => {
    expect(
      undeclaredEnvNames(
        ['STORE_PATH', 'NOT_WHOLE_VALUE', 'FIRST_DOC_ONLY', 'BASE_CHAIN_ID'],
        DOCUMENTS,
      ),
    ).toEqual(['FIRST_DOC_ONLY', 'NOT_WHOLE_VALUE']);
  });

  it('is empty when every variable is declared', () => {
    expect(undeclaredEnvNames(['STORE_PATH'], DOCUMENTS)).toEqual([]);
  });
});
