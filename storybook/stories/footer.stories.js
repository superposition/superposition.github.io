const footer = '<footer class="site-footer wide"><nav aria-label="Footer">' +
  '<a href="#storybook-root">Repositories</a><a href="#storybook-root">About</a><a href="#storybook-root">GitHub</a>' +
  '</nav></footer>';

export default {
  title: 'Components/Footer',
  parameters: {
    usedOn: ['_layouts/default.html'],
    docs: {
      description: {
        component:
          'The shared footer links to Repositories, About, and GitHub.',
      },
    },
  },
  render: (args) => args.body,
  argTypes: { body: { control: false } },
};

export const Default = {
  args: { body: footer },
};

export const Focused = {
  args: { body: footer },
  parameters: {
    docs: {
      description: {
        story:
          'Tab into the row: each link takes the 2px --state ring at a 4px offset, measured at 12.93:1 on the ground.',
      },
    },
  },
};
