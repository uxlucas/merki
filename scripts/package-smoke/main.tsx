// Consumer usage, type-checked by scripts/package-smoke.ts against the packed package
// under moduleResolution bundler, node16 and node10.
import { useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { CalendarIcon, createIcon, type IconNode, type IconProps, type MerkiIcon } from 'merki-icons';

const Button = ({ icon: Icon, ...props }: { icon: MerkiIcon } & IconProps) => <Icon {...props} />;

const node: IconNode = [['circle', { cx: '8', cy: '8', r: '6' }]];
const DotIcon: MerkiIcon = createIcon('dot', node);

function App() {
  const ref = useRef<SVGSVGElement>(null);
  return (
    <div>
      <CalendarIcon />
      <CalendarIcon ref={ref} size="2rem" color="red" absoluteStrokeWidth title="Due date" className="x" onClick={() => {}} />
      <CalendarIcon aria-label="Due" data-testid="cal" />
      <Button icon={CalendarIcon} size={20} />
      <DotIcon />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
