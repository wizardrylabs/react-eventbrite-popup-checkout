import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import useEventbrite from './index.js';

let opened;
let listeners;

let widgets;

const checkoutUrl = ({ eventId, promoCode }) => (promoCode ? `${eventId}:${promoCode}` : eventId);

const createIframe = config => {
  const iframe = document.createElement('iframe');
  iframe.title = checkoutUrl(config);

  return iframe;
};

// Mimics the parts of Eventbrite's script that matter here: it listens on the document forever,
// matches clicks by the original ID, and resets its state for an event when a widget is created.
const createWidget = vi.fn(config => {
  const { eventId, modal, modalTriggerElementId, iframeContainerId } = config;
  widgets[eventId] = { config };

  if (!modal) {
    const container = document.getElementById(iframeContainerId);
    const link = document.createElement('a');
    link.setAttribute('data-automation', `checkout-widget-link-${eventId}`);
    container.append(createIframe(config));
    container.after(link);
    return;
  }

  const onClick = e => {
    if (e.target.closest(`[id="${modalTriggerElementId}"]`)) {
      const iframe = createIframe(config);
      iframe.id = `eventbrite-widget-modal-${eventId}`;
      widgets[eventId].originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      document.body.append(iframe);
      opened.push(checkoutUrl(config));
    }
  };

  document.addEventListener('click', onClick);
  listeners.push(onClick);
});

const closeModal = eventId => {
  const { config, originalOverflow } = widgets[eventId];
  document.body.style.overflow = originalOverflow;
  document.getElementById(`eventbrite-widget-modal-${eventId}`).remove();
  config.onWidgetModalClose?.();
};

const iframesIn = element => [...element.querySelectorAll('iframe')].map(iframe => iframe.title);

const Checkout = ({ eventId, modal = true, ...options }) => {
  const checkout = useEventbrite({ eventId, modal, ...options });

  if (!checkout) {
    return null;
  }

  return modal
    ? <button id={checkout.id} type="button">{eventId}</button>
    : <div id={checkout.id} data-testid={eventId} />;
};

const fireScriptEvent = type => act(() => {
  document.head.querySelectorAll('script').forEach(script => {
    script.dispatchEvent(new Event(type));
  });
});

const loadScript = () => {
  window.EBWidgets = { createWidget };
  fireScriptEvent('load');
};

beforeEach(() => {
  opened = [];
  listeners = [];
  widgets = {};
  // Freeze the clock so that IDs can't be unique by luck of timing.
  vi.useFakeTimers({ toFake: ['Date'] });
});

afterEach(() => {
  cleanup();
  listeners.forEach(listener => document.removeEventListener('click', listener));
  document.body.innerHTML = '';
  document.body.removeAttribute('style');
  delete window.EBWidgets;
  createWidget.mockClear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('modal button still opens checkout after a re-render', () => {
  const { rerender } = render(<Checkout eventId="1" />);
  loadScript();

  vi.advanceTimersByTime(1000);
  rerender(<Checkout eventId="1" />);
  fireEvent.click(screen.getByRole('button'));

  expect(createWidget).toHaveBeenCalledTimes(1);
  expect(opened).toEqual(['1']);
});

test('modal buttons on the same page each open their own event', () => {
  window.EBWidgets = { createWidget };
  render(<><Checkout eventId="1" /><Checkout eventId="2" /></>);

  fireEvent.click(screen.getByText('2'));

  expect(opened).toEqual(['2']);
});

test('embedded checkouts on the same page use their own containers', () => {
  window.EBWidgets = { createWidget };
  render(<><Checkout eventId="1" modal={false} /><Checkout eventId="2" modal={false} /></>);

  const containers = Object.fromEntries(
    createWidget.mock.calls.map(([config]) => [config.eventId, config.iframeContainerId]),
  );

  expect(containers).toEqual({
    1: screen.getByTestId('1').id,
    2: screen.getByTestId('2').id,
  });
  expect(containers[1]).not.toBe(containers[2]);
});

test('logs a helpful message when the Eventbrite script fails to load', () => {
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  render(<Checkout eventId="1" />);

  fireScriptEvent('error');

  expect(consoleError).toHaveBeenCalledWith(
    'Failed to load Eventbrite script from https://www.eventbrite.com/static/widgets/eb_widgets.js',
  );
  expect(screen.queryByRole('button')).toBeNull();
});

test('modal opens the new event and promo code after they change', () => {
  window.EBWidgets = { createWidget };
  const { rerender } = render(<Checkout eventId="1" />);

  rerender(<Checkout eventId="2" />);
  fireEvent.click(screen.getByRole('button'));
  closeModal('2');
  rerender(<Checkout eventId="2" promoCode="SAVE" />);
  fireEvent.click(screen.getByRole('button'));

  expect(opened).toEqual(['2', '2:SAVE']);
});

test('changing back to an earlier event opens it once', () => {
  window.EBWidgets = { createWidget };
  const { rerender } = render(<Checkout eventId="1" />);

  rerender(<Checkout eventId="2" />);
  rerender(<Checkout eventId="1" />);
  fireEvent.click(screen.getByRole('button'));

  expect(opened).toEqual(['1']);
});

test('a change while the modal is open waits until it closes', () => {
  window.EBWidgets = { createWidget };
  document.body.style.overflow = 'scroll';
  const { rerender } = render(<Checkout eventId="1" />);
  fireEvent.click(screen.getByRole('button'));

  rerender(<Checkout eventId="1" promoCode="SAVE" />);
  expect(createWidget).toHaveBeenCalledTimes(1);

  closeModal('1');
  expect(document.body.style.overflow).toBe('scroll');
  expect(createWidget).toHaveBeenCalledTimes(2);

  fireEvent.click(screen.getByRole('button'));
  expect(opened).toEqual(['1', '1:SAVE']);
});

test('a waiting change is dropped if the component unmounts', () => {
  window.EBWidgets = { createWidget };
  const { rerender, unmount } = render(<Checkout eventId="1" />);
  fireEvent.click(screen.getByRole('button'));
  rerender(<Checkout eventId="1" promoCode="SAVE" />);

  unmount();
  closeModal('1');

  expect(createWidget).toHaveBeenCalledTimes(1);
});

test('embedded checkout is replaced when the event or promo code changes', () => {
  window.EBWidgets = { createWidget };
  const { container, rerender } = render(<Checkout eventId="1" modal={false} />);

  rerender(<Checkout eventId="2" modal={false} />);
  expect(iframesIn(container)).toEqual(['2']);

  rerender(<Checkout eventId="2" modal={false} promoCode="SAVE" />);
  expect(iframesIn(container)).toEqual(['2:SAVE']);
  expect(container.querySelectorAll('a')).toHaveLength(1);
});

test('the latest onOrderComplete is called without recreating the widget', () => {
  window.EBWidgets = { createWidget };
  const first = vi.fn();
  const second = vi.fn();
  const { rerender } = render(<Checkout eventId="1" onOrderComplete={first} />);

  rerender(<Checkout eventId="1" onOrderComplete={second} />);
  widgets['1'].config.onOrderComplete({ orderId: '123' });

  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalledWith({ orderId: '123' });
  expect(createWidget).toHaveBeenCalledTimes(1);
});

test('embedded checkout updates correctly in strict mode', () => {
  window.EBWidgets = { createWidget };
  const { container, rerender } = render(
    <React.StrictMode><Checkout eventId="1" modal={false} /></React.StrictMode>,
  );

  rerender(<React.StrictMode><Checkout eventId="2" modal={false} /></React.StrictMode>);

  expect(iframesIn(container)).toEqual(['2']);
});
