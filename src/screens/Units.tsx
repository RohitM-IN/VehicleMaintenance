import { currencySign, fmtKm, fmtMileage, fmtVolume } from '../lib/format';
import { CURRENCIES, PRESETS, presetOf, setUnits, useUnits, type DistanceUnit, type EconomyUnit, type PresetName, type VolumeUnit } from '../lib/units';
import { ChoiceField, FieldCard, Roll, Segmented } from '../ui';

const DISTANCE: { value: DistanceUnit; label: string }[] = [
  { value: 'km', label: 'Kilometres' },
  { value: 'mi', label: 'Miles' },
];
const VOLUME: { value: VolumeUnit; label: string }[] = [
  { value: 'l', label: 'Litres' },
  { value: 'gal-us', label: 'US gallons' },
  { value: 'gal-uk', label: 'UK gallons' },
];
const ECONOMY: { value: EconomyUnit; label: string }[] = [
  { value: 'km/l', label: 'km/L' },
  { value: 'l/100km', label: 'L/100 km' },
  { value: 'mpg-us', label: 'US mpg' },
  { value: 'mpg-uk', label: 'UK mpg' },
];
/** Sample tank, in stored units: about 300 miles on 10 US gallons. */
const SAMPLE = { km: 480, litres: 32 };
const currencyLabel = (c: string) => (currencySign(c) === c ? c : `${currencySign(c)} ${c}`);

/** Pick a country's usual set, or each unit on its own. The sample at the top rolls to the new figures. */
export default function Units() {
  const units = useUnits();
  return (
    <div className="stack" data-tight>
      <div className="live" aria-live="polite">
        <div>
          <b>
            <Roll text={fmtMileage(SAMPLE.km / SAMPLE.litres)} />
          </b>
          <span>
            {fmtKm(SAMPLE.km)} on {fmtVolume(SAMPLE.litres)}
          </span>
        </div>
      </div>
      <div className="seg-line">
        <Segmented<PresetName>
          label="Usual units for"
          value={presetOf(units)}
          onChange={(p) => setUnits(PRESETS[p])}
          options={[
            { value: 'metric', label: 'Metric' },
            { value: 'us', label: 'US' },
            { value: 'uk', label: 'UK' },
          ]}
        />
      </div>
      <FieldCard footer="Entries you've already saved are converted for you. Nothing is lost by switching.">
        <ChoiceField label="Distance" name="distance" options={DISTANCE} value={units.distance} onChange={(v) => setUnits({ distance: v as DistanceUnit })} />
        <ChoiceField label="Fuel" name="volume" options={VOLUME} value={units.volume} onChange={(v) => setUnits({ volume: v as VolumeUnit })} />
        <ChoiceField label="Mileage" name="economy" options={ECONOMY} value={units.economy} onChange={(v) => setUnits({ economy: v as EconomyUnit })} />
      </FieldCard>
      <FieldCard footer="Changes the sign only. Amounts aren't converted between currencies.">
        <ChoiceField
          label="Currency"
          name="currency"
          options={(CURRENCIES.includes(units.currency) ? CURRENCIES : [units.currency, ...CURRENCIES]).map((c) => ({ value: c, label: currencyLabel(c) }))}
          value={units.currency}
          onChange={(currency) => setUnits({ currency })}
        />
      </FieldCard>
    </div>
  );
}
