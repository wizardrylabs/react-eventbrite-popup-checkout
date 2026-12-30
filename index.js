import React from 'react';

const TAG_ID = `EB_SCRIPT_${Date.now()}`;
const SCRIPT_URL = 'https://www.eventbrite.com/static/widgets/eb_widgets.js';

let widgetCount = 0;

const createWidgetId = () => {
  widgetCount += 1;

  return `EB_${Date.now()}_${widgetCount}`;
};

// Creating a widget resets what Eventbrite has stored for that event, including the page styles
// it restores when the modal closes. So while an event's modal is open, new widgets for it wait.
const waitingForClose = new Set();

const createWhenClosed = config => {
  const create = () => {
    if (document.getElementById(`eventbrite-widget-modal-${config.eventId}`)) {
      waitingForClose.add(create);
    } else {
      window.EBWidgets.createWidget(config);
    }
  };

  create();

  return () => waitingForClose.delete(create);
};

const onWidgetModalClose = () => {
  const waiting = [...waitingForClose];

  waitingForClose.clear();
  waiting.forEach(create => create());
};

const useEventbrite = ({
  eventId,
  modal,
  onOrderComplete,
  iFrameHeight,
  iFrameAutoAdapt,
  promoCode,
}) => {
  // Eventbrite can't update or remove a widget, and keeps matching clicks on the ID it was given.
  // So the ID has to stay the same between renders, and a different checkout needs a new one.
  const id = React.useMemo(createWidgetId, [eventId, Boolean(modal), promoCode || '']);
  const onOrderCompleteRef = React.useRef(onOrderComplete);
  const [isLoaded, setLoaded] = React.useState(false);
  const onLoad = React.useCallback(() => setLoaded(true), [setLoaded]);
  const onErr = React.useCallback(e => {
    console.error(`Failed to load Eventbrite script from ${SCRIPT_URL}`);
    console.error(e);

    setLoaded(false);
  }, [setLoaded]);

  React.useEffect(() => {
    if (window?.EBWidgets) {
      setLoaded(true);
      return;
    }

    const existing = document.getElementById(TAG_ID);

    if (existing) {
      existing.remove();
    }

    const script = document.createElement('script');
    script.id = TAG_ID;
    script.async = true;
    script.src = SCRIPT_URL;
    script.addEventListener('load', onLoad);
    script.addEventListener('error', onErr);
    script.addEventListener('abort', onErr);
    document.head.appendChild(script);

    return () => {
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onErr);
      script.removeEventListener('abort', onErr);
      script.remove();
      setLoaded(false);
    };
  }, [
    setLoaded,
    onLoad,
    onErr,
  ]);

  React.useEffect(() => {
    onOrderCompleteRef.current = onOrderComplete;
  }, [onOrderComplete]);

  React.useEffect(() => {
    if (!isLoaded) {
      return;
    }

    const config = {
      widgetType: 'checkout',
      eventId,
      onOrderComplete: order => onOrderCompleteRef.current?.(order),
      modal,
    };

    if (modal) {
      config.modalTriggerElementId = id;
      config.onWidgetModalClose = onWidgetModalClose;
    } else {
      config.iframeContainerId = id;
      config.iframeContainerHeight = iFrameHeight || 425;
      config.iframeAutoAdapt = iFrameAutoAdapt || 100;
    }

    if (promoCode) {
      config.promoCode = promoCode;
    }

    if (modal) {
      return createWhenClosed(config);
    }

    const container = document.getElementById(id);
    const lastChild = container?.lastElementChild;

    window.EBWidgets.createWidget(config);

    const iframe = container?.lastElementChild;

    return () => {
      if (iframe && iframe !== lastChild) {
        iframe.remove();
      }

      // Eventbrite can also add a link to the event right after the container.
      const link = container?.nextElementSibling;

      if (link?.getAttribute('data-automation') === `checkout-widget-link-${eventId}`) {
        link.remove();
      }
    };
  }, [isLoaded, id]);

  return isLoaded ? { id } : null;
};

export default useEventbrite;
