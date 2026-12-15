import { Steps as AntdSteps } from 'antd';
import { styled } from 'styled-components';

import { COLOR } from '@/constants';

export const Steps = styled(AntdSteps)`
  .ant-steps-item-title {
    color: ${COLOR.TEXT_NEUTRAL_PRIMARY} !important;
  }

  .ant-steps-item-error .ant-steps-item-title {
    color: ${COLOR.TEXT_COLOR.ERROR.DEFAULT} !important;
  }

  .ant-steps-item-description {
    color: ${COLOR.TEXT_NEUTRAL_TERTIARY} !important;
  }

  .ant-steps-item-wait .ant-steps-item-icon {
    background-color: ${COLOR.GRAY_1};
  }

  && .ant-steps-item-wait .ant-steps-item-icon > .ant-steps-icon {
    color: ${COLOR.TEXT_NEUTRAL_TERTIARY};
  }

  /* Border matches the fill, so the finished circle keeps no visible ring. */
  && .ant-steps-item-finish .ant-steps-item-icon {
    background-color: ${COLOR.PURPLE_LIGHT_3};
    border-color: ${COLOR.PURPLE_LIGHT_3};
  }

  .ant-steps-item-icon {
    font-size: 16px !important;
    width: 32px !important;
    height: 32px !important;
    border-radius: 50% !important;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .ant-steps-item-tail {
    inset-inline-start: 16px !important;
    top: 4px !important;

    &::after {
      background-color: ${COLOR.GRAY_3} !important;
    }
  }
`;
