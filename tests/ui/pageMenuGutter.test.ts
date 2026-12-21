// The ⋯ page menu sits in its own strip at the right, clear of the page's scroll bar (owner, 21 Dec:
// "three dots button collides with vertical scroll bar").
import { MENU_BUTTON, MENU_GUTTER, MENU_RIGHT } from '../../src/ui/PageMenu';

test('the button fits inside the strip the page leaves free, with room to spare for the scroll bar', () => {
  expect(MENU_RIGHT + MENU_BUTTON + 4).toBeLessThanOrEqual(MENU_GUTTER);
});
