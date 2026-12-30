# React Eventbrite Checkout
[![npm version](https://badge.fury.io/js/react-eventbrite-popup-checkout.svg)](https://badge.fury.io/js/react-eventbrite-popup-checkout)

A React component that loads and wraps Eventbrite's checkout widgets.

## Install
If using NPM:
```
$ npm install react-eventbrite-popup-checkout --save
```

If using Yarn:
```
$ yarn add react-eventbrite-popup-checkout
```

## Usage
**Note:** In-app checkout will only trigger when your app is served with **HTTPS**. Otherwise, the component directs the user to Eventbrite's website to complete the purchase.

### Modal Example
![plot](./images/modal.gif)

Create a button that triggers a checkout modal.

```jsx
import React from 'react';
import useEventbrite from 'react-eventbrite-popup-checkout';

const App = () => {
  const handleOrderCompleted = React.useCallback(() => {
    console.log('Order was completed successfully');
  }, []);
  const modalButtonCheckout = useEventbrite({
    eventId: 'YOUR-EB-EVENT-ID',
    modal: true,
    onOrderComplete: handleOrderCompleted,
  });
  
  return (
    <div id="my-app">
      {/* guard for null - resolves when Eventbrite loads */}
      {modalButtonCheckout && (
        <button id={modalButtonCheckout.id} type="button">
          Modal Checkout
        </button>
      )}
    </div>
  )
};
```

### Embedded iFrame Example
![plot](./images/iframe.gif)

Embed an iFrame checkout.

```jsx
import React from 'react';
import useEventbrite from 'react-eventbrite-popup-checkout';

const App = () => {
  const handleOrderCompleted = React.useCallback(() => {
    console.log('Order was completed successfully');
  }, []);
  const iframeCheckout = useEventbrite({
    eventId: 'YOUR-EB-EVENT-ID',
    modal: false,
    onOrderComplete: handleOrderCompleted,
    iFrameHeight: 500, // optional
    iFrameAutoAdapt: 100, // optional - The widget's viewport percentage (between 75-100)
  });
  
  return (
    <div id="my-app">
      {/* guard for null - resolves when Eventbrite loads */}
      {iframeCheckout && (
        <div id={iframeCheckout.id} />
      )}
    </div>
  )
};
```

### Auto Apply Promo Code
You can pass `promoCode` to the `useEventbrite` hook to automatically apply a promo code during checkout.

### Order ID
Eventbrite passes the order's ID to `onOrderComplete`:

```jsx
onOrderComplete: ({ orderId }) => console.log(`Order ${orderId} was completed`),
```

TypeScript users can import the argument's type as `EventbriteOrder`.

### Changing Options
- `eventId`, `promoCode` and `modal` can change at any time, and the checkout updates to match. An embedded checkout reloads when they change, so avoid changing them while someone is checking out. An open modal isn't interrupted; the change applies once it closes.
- `onOrderComplete` can change at any time without reloading the checkout.
- `iFrameHeight` and `iFrameAutoAdapt` are only read when the checkout is created.

## Support
If you have any questions or need help, feel free to reach out to [Wizard Labs](https://www.wizardlabs.com/).
