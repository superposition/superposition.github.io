import home from '../../index.html?raw';
import '../../assets/medley/hero.css';

const hero = home.match(/<section class="medley-hero"[\s\S]*?<\/section>/)[0]
  .replace(/\{\{\s*'([^']+)'\s*\|\s*relative_url\s*\}\}/g, '$1');

export default {
  title: 'Components/Hero',
  parameters: {
    usedOn: ['index.html'],
    docs: {
      description: {
        component: 'The Superposition homepage hero. This story renders the poster shown while the scene loads and for readers who prefer reduced motion.',
      },
    },
  },
  render: () => hero,
};

export const Default = {};
export const Narrow = {
  globals: { viewport: { value: 'phone-375' } },
  parameters: { viewport: { defaultViewport: 'phone-375' } },
};
