import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import useEventbrite from './index.js';

let opened;
let listeners;

// Like Eventbrite's script, this listens on the document and matches clicks by the original ID.
const createWidget = vi.fn(({ eventId, modalTriggerElementId }) => {
  const onClick = e => {
    if (e.target.closest(`[id="${modalTriggerElementId}"]`)) {
      opened.push(eventId);
    }
  };

  document.addEventListener('click', onClick);
  listeners.push(onClick);
});

const Checkout = ({ eventId, modal = true }) => {
  const checkout = useEventbrite({ eventId, modal });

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
  // Freeze the clock so that IDs can't be unique by luck of timing.
  vi.useFakeTimers({ toFake: ['Date'] });
});

afterEach(() => {
  cleanup();
  listeners.forEach(listener => document.removeEventListener('click', listener));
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
