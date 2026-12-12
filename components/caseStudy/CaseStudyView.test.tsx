import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { transitionNames } from '@/test/stubs/ViewTransition';
import CaseStudyView, { type CaseStudyViewData } from './CaseStudyView';

vi.mock(
  '@/components/ViewTransition',
  () => import('@/test/stubs/ViewTransition'),
);
vi.mock('@/components/SanityImage', () => import('@/test/stubs/SanityImage'));

const hero = {
  _type: 'image',
  alt: '',
  caption: 'Photo: Signature Healthcare',
  asset: { _id: 'hero-1', url: 'https://cdn.example/hero.jpg', metadata: null },
};

const body = [
  {
    _type: 'block',
    _key: 'b1',
    style: 'h2',
    markDefs: [],
    children: [{ _type: 'span', _key: 's1', text: 'Project:' }],
  },
];

const data = (fields: Partial<CaseStudyViewData> = {}): CaseStudyViewData => ({
  title: 'Signature Healthcare',
  headerStyle: 'panel',
  heroImage: hero,
  stats: [
    { label: 'PV', value: '1.86 MW' },
    { label: 'PPA', value: '25 years' },
  ],
  stateShape: {
    name: 'Massachusetts',
    path: 'M0,200L148.6,200L148.6,0L0,0Z',
    width: 148.6,
    height: 200,
    pin: { x: 74.3, y: 100 },
    place: 'Brockton, MA',
  },
  partner: {
    name: 'Siemens',
    logo: { asset: { _id: 'logo-1', metadata: null } },
  },
  body,
  ...fields,
});

const show = (fields?: Partial<CaseStudyViewData>) =>
  render(
    <CaseStudyView slug="signature-healthcare" caseStudy={data(fields)} />,
  );

const header = () => {
  const banner = document.querySelector<HTMLElement>('[data-header]');
  if (!banner) throw new Error('The page has no case study header.');
  return banner;
};

describe('CaseStudyView header (AC-5.3, D-62)', () => {
  it('shows "Case Study:", the title, and the photo in the blue panel header', () => {
    show();
    expect(header()).toHaveAttribute('data-header', 'panel');
    expect(within(header()).getByText('Case Study:')).toBeInTheDocument();
    expect(
      within(header()).getByRole('heading', {
        level: 1,
        name: 'Signature Healthcare',
      }),
    ).toBeInTheDocument();
    expect(header().querySelector('[data-image-id="hero-1"]')).not.toBeNull();
    expect(screen.getByText('Photo: Signature Healthcare')).toBeInTheDocument();
  });

  it('puts the title over the photo when the editor picks that header', () => {
    show({ headerStyle: 'photo' });
    expect(header()).toHaveAttribute('data-header', 'photo');
    expect(header().querySelector('[data-image-id="hero-1"]')).not.toBeNull();
  });

  it('uses the blue panel when the header is unset, or when the photo header has no photo', () => {
    show({ headerStyle: null });
    expect(header()).toHaveAttribute('data-header', 'panel');
    document.body.innerHTML = '';
    show({ headerStyle: 'photo', heroImage: null });
    expect(header()).toHaveAttribute('data-header', 'panel');
  });

  it("gives the title and the photo the archive card's transition names (AC-5.2)", () => {
    for (const headerStyle of ['panel', 'photo'] as const) {
      const { container, unmount } = show({ headerStyle });
      expect(transitionNames(container)).toEqual([
        ['title-caseStudy-signature-healthcare', 'morph'],
        ['media-caseStudy-signature-healthcare', 'morph-media'],
      ]);
      unmount();
    }
  });
});

describe('CaseStudyView facts (AC-5.3, D-62)', () => {
  it('lists each stat as a term and its value', () => {
    show();
    expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual(
      ['PV', 'PPA'],
    );
    expect(
      screen.getAllByRole('definition').map((value) => value.textContent),
    ).toEqual(['1.86 MW', '25 years']);
  });

  it("draws the project's state with a pin, and names the place", () => {
    show();
    const map = screen.getByRole('figure', { name: 'Brockton, MA' });
    expect(map.querySelector('svg path')).toHaveAttribute(
      'd',
      'M0,200L148.6,200L148.6,0L0,0Z',
    );
    expect(map.querySelector('[data-pin]')).not.toBeNull();
  });

  it('shows the place without a pin when the project has no coordinates', () => {
    show({
      stateShape: { ...data().stateShape!, pin: null },
    });
    const map = screen.getByRole('figure', { name: 'Brockton, MA' });
    expect(map.querySelector('[data-pin]')).toBeNull();
  });

  it("shows the editor's map image in place of the drawn map", () => {
    show({
      mapImage: {
        alt: 'Brockton, Massachusetts',
        asset: { _id: 'map-1', metadata: null },
      },
    });
    expect(
      screen.getByRole('img', { name: 'Brockton, Massachusetts' }),
    ).toHaveAttribute('data-image-id', 'map-1');
    expect(screen.queryByText('Brockton, MA')).toBeNull();
    expect(document.querySelector('[data-pin]')).toBeNull();
  });

  it('shows the map image without a project to draw from', () => {
    show({
      stateShape: null,
      mapImage: { alt: 'Boston', asset: { _id: 'map-1', metadata: null } },
    });
    expect(screen.getByRole('img', { name: 'Boston' })).toBeInTheDocument();
  });

  it("shows the partner's logo, named by the partner, else the name", () => {
    show();
    expect(screen.getByText('Partner:')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Siemens' })).toHaveAttribute(
      'data-image-id',
      'logo-1',
    );
    document.body.innerHTML = '';
    show({ partner: { name: 'Siemens', logo: null } });
    expect(screen.getByText('Siemens')).toBeInTheDocument();
  });

  it('leaves out the stats, the map, and the partner when there are none', () => {
    show({ stats: [], stateShape: null, partner: null });
    expect(screen.queryAllByRole('term')).toEqual([]);
    expect(screen.queryByText('Brockton, MA')).toBeNull();
    expect(screen.queryByText('Partner:')).toBeNull();
  });

  it('shows the rich body after the facts', () => {
    show();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Project:' }),
    ).toBeInTheDocument();
  });
});
