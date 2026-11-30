export default {
  title: 'Components/Skeleton',
  parameters: {
    usedOn: ['style.md'],
    docs: {
      description: { component: 'A static frame and a label for an image in flight.' },
    },
  },
  render: (args) => args.body,
  argTypes: { body: { control: false } },
};

function placeholder(label) {
  return '<div class="wide skeleton" style="position: relative; min-height: 220px;"><span class="skeleton-label">' + label + '</span></div>';
}

export const Loading = {
  args: { body: placeholder('Loading the Carina Nebula') },
};

export const Loaded = {
  args: {
    body: '<figure class="wide figure"><img src="/assets/art/galaxy/carina-1600.webp" alt="The Cosmic Cliffs of the Carina Nebula." width="1920" height="1111"></figure>',
  },
};

export const Failed = {
  args: { body: placeholder('<span class="alert">The photograph did not load</span> Carina Nebula') },
};
