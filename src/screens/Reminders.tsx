import { IconBell } from '../components/icons';
import { EmptyState, HeroTitle, Inspector, ListGroup, Screen, useIsWide } from '../ui';
import { ReminderRow, STATE_LABEL, reminderRows, useDetails, type VehicleScope } from './shared';
import { useShell } from './shell';

const GROUPS = ['overdue', 'soon', 'ok', 'unknown'] as const;

/** Everything being tracked, most urgent first. Tap for details; Done, a swipe or the menu marks it done today. */
export default function Reminders({ scope }: { scope: VehicleScope }) {
  const shell = useShell();
  const details = useDetails();
  const wide = useIsWide();
  const rows = reminderRows(scope);
  const overdue = rows.filter((x) => x.s.state === 'overdue').length;
  const picked = wide ? (rows.find((x) => x.r.id === shell.selected) ?? rows[0]) : undefined;

  return (
    <Screen
      top={shell.backBar}
      banners={shell.banners}
      hero={<HeroTitle title="Reminders" sub={!rows.length ? 'Nothing to track yet' : overdue ? `${overdue} overdue` : 'All up to date'} />}
    >
      {rows.length === 0 ? (
        <EmptyState icon={<IconBell size={24} />} title="No reminders yet" message="Add oil changes, insurance or tyres." action={{ label: 'Add reminder', onPress: () => shell.open({ view: 'reminder' }) }} />
      ) : (
        <div className="columns" data-split="end">
          <div className="stack">
            {GROUPS.map((state) => {
              const group = rows.filter((x) => x.s.state === state);
              return (
                group.length > 0 && (
                  <ListGroup key={state} live title={STATE_LABEL[state]}>
                    {group.map((x) => (
                      <ReminderRow key={x.r.id} {...x} selected={x.r.id === picked?.r.id} />
                    ))}
                  </ListGroup>
                )
              );
            })}
          </div>
          {picked && <Inspector {...details.reminder(picked)} />}
        </div>
      )}
    </Screen>
  );
}
