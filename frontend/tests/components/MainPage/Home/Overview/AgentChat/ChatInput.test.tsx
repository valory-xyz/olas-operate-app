import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { ChatInput } from '../../../../../../components/MainPage/Home/Overview/AgentChat/ChatInput';
import { COLOR, SHADOW } from '../../../../../../constants';

type ChatInputProps = React.ComponentProps<typeof ChatInput>;

const renderInput = (overrides: Partial<ChatInputProps> = {}) => {
  const props: ChatInputProps = {
    text: 'Why?',
    onTextChange: jest.fn(),
    onSend: jest.fn(() => true),
    availability: 'ready',
    isMessagesOnly: false,
    onMessagesOnlyChange: jest.fn(),
    isBusyNoticeOpen: false,
    onBusyNoticeClose: jest.fn(),
    ...overrides,
  };
  render(<ChatInput {...props} />);
  return props;
};

const sendButton = () => screen.getByRole('button', { name: 'Send' });
const textarea = () => screen.getByRole('textbox', { name: 'Message' });

describe('ChatInput Enter key', () => {
  it('sends on Enter', () => {
    const { onSend, onTextChange } = renderInput();

    fireEvent.keyDown(textarea(), { key: 'Enter' });

    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onTextChange).toHaveBeenCalledWith('');
  });

  it('does not send on the Enter that confirms an IME composition', () => {
    const { onSend } = renderInput();

    fireEvent.keyDown(textarea(), { key: 'Enter', isComposing: true });

    expect(onSend).not.toHaveBeenCalled();
  });

  it('keeps the text when the message was not queued', () => {
    const { onTextChange } = renderInput({ onSend: jest.fn(() => false) });

    fireEvent.keyDown(textarea(), { key: 'Enter' });

    expect(onTextChange).not.toHaveBeenCalled();
  });
});

describe('ChatInput Send button', () => {
  it('sends on the first click', () => {
    const { onSend, onTextChange } = renderInput();

    fireEvent.click(sendButton());

    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onTextChange).toHaveBeenCalledWith('');
  });

  it('shows the usual placeholder when the agent is not starting', () => {
    renderInput();

    expect(textarea()).toHaveAttribute(
      'placeholder',
      'Ask your agent or give it guidance...',
    );
  });

  it('shows the starting placeholder while the agent is starting', () => {
    renderInput({ availability: 'starting' });

    expect(textarea()).toHaveAttribute(
      'placeholder',
      "Your agent is starting. You can chat once it's ready.",
    );
  });

  it('disables the input and Send while the agent is starting', () => {
    renderInput({ availability: 'starting' });

    expect(textarea()).toBeDisabled();
    expect(sendButton()).toBeDisabled();
  });

  it('disables the input with the usual placeholder when the agent is unavailable', () => {
    renderInput({ availability: 'unavailable' });

    expect(textarea()).toBeDisabled();
    expect(textarea()).toHaveAttribute(
      'placeholder',
      'Ask your agent or give it guidance...',
    );
    expect(sendButton()).toBeDisabled();
  });

  it('does not send empty text', () => {
    const { onSend } = renderInput({ text: '   ' });

    fireEvent.click(sendButton());

    expect(onSend).not.toHaveBeenCalled();
  });

  it('shows no message cost on hover', () => {
    jest.useFakeTimers();
    renderInput();

    document.querySelectorAll('svg').forEach((icon) => {
      fireEvent.mouseEnter(icon);
    });
    act(() => {
      jest.runAllTimers();
    });
    jest.useRealTimers();

    expect(document.body).not.toHaveTextContent(/\$0\.01|costs|paid from/);
  });

  it('closes the busy notice when it is dismissed', () => {
    jest.useFakeTimers();
    const { onBusyNoticeClose } = renderInput({ isBusyNoticeOpen: true });

    fireEvent.mouseLeave(sendButton());
    act(() => {
      jest.runAllTimers();
    });
    jest.useRealTimers();

    expect(onBusyNoticeClose).toHaveBeenCalledTimes(1);
  });
});

describe('ChatInput look', () => {
  const boxOf = () => textarea().closest('.ant-flex-vertical') as HTMLElement;

  it('pads the box 8 px, 8 px above the bar (rows 138a, 138d)', () => {
    renderInput();

    expect(getComputedStyle(boxOf()).padding).toBe('8px');
    expect(boxOf()).toHaveStyle({ gap: '8px' });
  });

  it('insets the text 4/12/0/8 at 14/20 (rows 138b, 138c)', () => {
    renderInput();

    const style = getComputedStyle(textarea());
    expect(style.padding).toBe('4px 12px 0px 8px');
    expect(style.fontSize).toBe('14px');
    expect(style.lineHeight).toBe('20px');
  });

  it('insets the Messages only bar 4 px (row 138e)', () => {
    renderInput();

    expect(
      getComputedStyle(
        screen.getByRole('button', { name: /Messages only/ })
          .parentElement as Element,
      ).paddingLeft,
    ).toBe('4px');
  });

  it('darkens the border once text is typed (row 138f)', () => {
    renderInput();

    expect(getComputedStyle(boxOf()).border).toContain('#c3cfdf');
  });

  it('keeps the empty box border light (row 138f)', () => {
    renderInput({ text: '' });

    expect(getComputedStyle(boxOf()).border).toContain('#dfe6ec');
  });

  it('keeps the disabled box fully opaque (row 138g)', () => {
    renderInput({ availability: 'starting' });

    // Unset, so the box stays at opacity 1.
    expect(getComputedStyle(boxOf()).opacity).toBe('');
  });

  it('shows the busy notice without an arrow, at radius 12 with the white rim (rows 138h, 138j, 138k)', () => {
    renderInput({ isBusyNoticeOpen: true });

    expect(document.querySelector('.ant-popover-arrow')).toBeNull();
    expect(document.querySelector('.ant-popover-inner')).toHaveStyle({
      borderRadius: '12px',
      boxShadow: SHADOW.POPOVER_EDGED,
    });
  });

  describe('Messages only chip', () => {
    const chip = () => screen.getByRole('button', { name: /Messages only/ });

    // jsdom has no :hover, so read the rules styled-components wrote, not antd's.
    const rulesOf = (element: Element) => {
      const css = Array.from(document.querySelectorAll('style'))
        .map((style) => style.textContent ?? '')
        .join('');
      return Array.from(element.classList)
        .filter((className) => !/^(ant|css)-/.test(className))
        .flatMap(
          (className) =>
            css.match(new RegExp(`\\.${className}[^{]*\\{[^}]*\\}`, 'g')) ?? [],
        )
        .join('\n')
        .toLowerCase();
    };

    it('rounds the chip 10 px with a 16 px chat icon (rows 144b, 144c)', () => {
      renderInput();

      expect(getComputedStyle(chip()).borderRadius).toBe('10px');
      expect(chip().querySelector('svg')).toHaveAttribute('width', '16');
    });

    it('shows a 12 px x when on (row 144e)', () => {
      renderInput({ isMessagesOnly: true });

      const icons = chip().querySelectorAll('svg');
      expect(icons[icons.length - 1]).toHaveAttribute('width', '12');
    });

    it('keeps the On label purple at rest (row 144d)', () => {
      renderInput({ isMessagesOnly: true });

      const restingRules = rulesOf(chip())
        .split('\n')
        .filter((rule) => !rule.includes(':hover'));
      expect(restingRules.join('\n')).toContain(
        `color:${COLOR.PURPLE.toLowerCase()}`,
      );
    });

    it('has no fill when on, and a light purple hover with no bevel (row 144d)', () => {
      renderInput({ isMessagesOnly: true });

      const rules = rulesOf(chip());
      expect(rules).not.toContain(COLOR.PURPLE_LIGHT_3.toLowerCase());
      const hoverRule = rules
        .split('\n')
        .find((rule) => rule.includes(':hover'));
      expect(hoverRule).toContain(
        `background:${COLOR.PURPLE_LIGHT_4.toLowerCase()}`,
      );
      expect(hoverRule).toContain(`color:${COLOR.PURPLE.toLowerCase()}`);
      expect(hoverRule).toContain('box-shadow:none');
    });

    it('leaves the off state to the ghost button styles (row 144d)', () => {
      renderInput();

      const rules = rulesOf(chip());
      expect(rules).not.toContain(':hover');
      expect(rules).not.toContain('background');
    });
  });
});
