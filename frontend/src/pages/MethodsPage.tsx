import { Band } from '../components/Band';
import { PageHead } from '../components/Headings';
import { Outage, useOutage } from '../components/Outage';
import { PageDate } from '../components/PageDate';
import { usePageTitle } from '../lib/misc';
import { Limitations } from './methods/Limitations';
import { Models } from './methods/Models';
import { OnThisPage } from './methods/OnThisPage';
import { Snapshot, Sources } from './methods/Snapshot';
import { Validation } from './methods/Validation';
import { WhenWaiting } from './methods/WhenWaiting';

export default function MethodsPage() {
  usePageTitle('Methods');
  const outage = useOutage();
  const head = (
    <PageHead
      title="Methods"
      lede="How the figures on this site are made, how they compare with official statistics, and what the models can and cannot tell you."
      aside={<PageDate />}
    />
  );
  if (outage) {
    return (
      <>
        {head}
        <Outage outage={outage} />
      </>
    );
  }
  return (
    <>
      {head}
      <Band space="none" className="methods">
        <OnThisPage />
        <div className="method-sections">
          <Snapshot />
          <WhenWaiting />
          <Validation />
          <Models />
          <Sources />
          <Limitations />
        </div>
      </Band>
    </>
  );
}
