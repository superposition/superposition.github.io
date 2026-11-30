import { expect } from 'storybook/test';

const header = '<header class="site-header wide">' +
  '<a class="home-link" href="#storybook-root">Superposition</a>' +
  '<nav aria-label="Main navigation"><a href="#storybook-root" aria-current="page">Journal</a></nav></header>';

export default {
  title: 'Components/Nav',
  parameters: {
    usedOn: ['_layouts/default.html'],
    docs: {
      description: { component: 'The Superposition home link and Journal form the site header.' },
    },
  },
  render: () => header,
};

export const Desktop = {};

export const Narrow = {
  globals: { viewport: { value: 'phone-375' } },
  parameters: { viewport: { defaultViewport: 'phone-375' } },
  play: async ({ canvasElement }) => {
    const header = canvasElement.querySelector('.site-header');
    const links = [...header.querySelectorAll('a')];
    await expect(links).toHaveLength(2);
    await expect(new Set(links.map((a) => Math.round(a.getBoundingClientRect().top))).size).toBe(1);
    for (const link of links) await expect(link.getBoundingClientRect().height).toBeGreaterThanOrEqual(24);
    await expect(header.querySelector('button')).toBeNull();
  },
};
