import { render } from '@testing-library/react';
import { ReactNode } from 'react';

import { PredictUpdatePage } from '../../../../components/UpdateAgentPage/components/PredictUpdateForm';
import { styledRulesOf } from '../../../helpers/styledRules';

jest.mock('../../../../constants/providers', () => ({ PROVIDERS: {} }));

jest.mock('../../../../hooks', () => ({
  usePageState: () => ({ goto: jest.fn() }),
  useServices: () => ({ selectedService: undefined }),
}));

jest.mock(
  '../../../../components/SetupPage/SetupYourAgent/PredictAgentForm/usePredictFormValidate',
  () => ({
    usePredictFormValidate: () => ({
      geminiApiKeyValidationStatus: 'unknown',
      submitButtonText: 'Save Changes',
      updateSubmitButtonText: jest.fn(),
      validateForm: jest.fn(),
    }),
  }),
);

jest.mock('../../../../components/ui', () => ({
  RequiredMark: (label: ReactNode) => label,
}));

describe('PredictUpdateForm', () => {
  it('keeps 12px under the Gemini API key error, the Save button adding the rest (row 177e)', () => {
    const { container } = render(
      <PredictUpdatePage renderForm={(form) => <>{form}</>} />,
    );

    const item = container
      .querySelector('input[type="password"]')
      ?.closest('.ant-form-item') as HTMLElement;
    expect(styledRulesOf(item)).toMatch(
      /\.ant-form-item-explain \.ant-form-item-explain-error:last-child\{margin-bottom:12px;\}/,
    );
  });
});
