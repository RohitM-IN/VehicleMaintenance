import { useState } from 'react';
import { IconBell, IconFuel, IconHome, IconMore, IconWrench } from '../components/icons';
import { colors, type } from '../design/tokens';
import { AppNav, Banner, Button, ChoiceField, EmptyState, FieldCard, HeroTitle, Level, ListGroup, Ring, Row, Screen, Segmented, Sheet, SheetBody, SheetFoot, SheetHead, SkeletonCard, TextArea, TextField, ToastProvider, Toggle, loadMotion, useToast } from './index';
import './gallery.css';

void loadMotion();

const VARIANTS = ['primary', 'action', 'secondary', 'tertiary', 'destructive'] as const;
const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());

/** Every component on one page, for checking changes by eye. Development only: open the app at #gallery. */
export default function Gallery() {
  return (
    <ToastProvider>
      <Page />
    </ToastProvider>
  );
}

function Page() {
  const toast = useToast();
  const [tab, setTab] = useState('home');
  const [segment, setSegment] = useState('fuel');
  const [open, setOpen] = useState(false);
  const segments = [
    { value: 'fuel', label: 'Fuel' },
    { value: 'service', label: 'Service' },
  ];
  return (
    <div className="app">
      <AppNav
        items={[
          { id: 'home', label: 'Home', icon: IconHome },
          { id: 'bell', label: 'Reminders', icon: IconBell, badge: 2, sideOnly: true },
          { id: 'more', label: 'More', icon: IconMore },
        ]}
        value={{ tab, side: tab }}
        onSelect={setTab}
        add={{ label: 'Open a sheet', onPress: () => setOpen(true) }}
      />
      <main className="main">
        <Screen
          hero={
            <HeroTitle title="Gallery" sub="Every component, in both themes">
              <Segmented tone="hero" label="On the header" value={segment} onChange={setSegment} options={segments} />
            </HeroTitle>
          }
          banners={<Banner tone="warning" action={{ label: 'Retry', onPress: () => {} }}>Something needs attention.</Banner>}
        >
          <div className="gallery-row">
            {VARIANTS.map((v) => (
              <Button key={v} variant={v} onClick={() => toast({ message: v, action: { label: 'Undo', onPress: () => {} } })}>
                {v}
              </Button>
            ))}
            <Button loading>loading</Button>
            <Button disabled>disabled</Button>
          </div>
          <Segmented label="On the page" value={segment} onChange={setSegment} options={segments} />
          <ListGroup title="Rows" aside="Total" footer="A note under the card.">
            <Row icon={<IconFuel />} title="Icon and value" subtitle="Subtitle" value="₹2,400" note="15.20 km/L" onPress={() => {}} />
            <Row media={<Level value={0.7} />} title="Level" value="₹2,400" selected onPress={() => {}} />
            {(['overdue', 'soon', 'ok', 'none'] as const).map((tone) => (
              <Row key={tone} media={<Ring value={0.6} tone={tone}><IconWrench size={19} /></Ring>} title={tone} subtitle="Status line" tone={tone === 'overdue' || tone === 'soon' ? tone : undefined} chevron onPress={() => {}} />
            ))}
          </ListGroup>
          <EmptyState icon={<IconFuel size={24} />} title="Nothing yet" message="One line of help." action={{ label: 'Add', onPress: () => {} }} />
          <SkeletonCard h="96px" />
          <div className="gallery-row">
            {Object.keys(colors.light).map((c) => (
              <span key={c} className="gallery-swatch">
                <i style={{ background: `var(--color-${kebab(c)})` }} />
                {c}
              </span>
            ))}
          </div>
          {Object.keys(type).map((t) => (
            <p key={t} style={{ font: `var(--type-${kebab(t)})`, letterSpacing: `var(--tracking-${kebab(t)})` }}>
              {t} ₹54,780
            </p>
          ))}
        </Screen>
      </main>
      <Sheet open={open} onClose={() => setOpen(false)}>
        <SheetHead title="Sheet" />
        <SheetBody>
          <FieldCard title="Fields" footer="A note under the fields.">
            <TextField big label="Odometer" unit="km" placeholder="54,780" />
            <TextField stack label="Title" error="Say what was done" />
            <ChoiceField label="Category" name="c" defaultValue="a" options={[{ value: 'a', label: 'Service' }, { value: 'b', label: 'Repair' }]} />
            <Toggle label="Filled to full tank" description="Needed to work out mileage" defaultChecked />
            <TextArea label="Notes" rows={1} />
          </FieldCard>
        </SheetBody>
        <SheetFoot>
          <Button size="large" fullWidth onClick={() => setOpen(false)}>
            Save
          </Button>
        </SheetFoot>
      </Sheet>
    </div>
  );
}
