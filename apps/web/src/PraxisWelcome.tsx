import { memo, useId } from 'react';
import './welcome.css';

const contours = Array.from({ length: 26 }, (_, i) => {
  const t = i / 25;
  return [
    'M0 ' + (68 + 54*t),
    'C104 ' + (174 - 126*t) + ' 164 ' + (6 + 133*t) + ' 242 ' + (55 + 44*t),
    'S344 ' + (111 - 31*t) + ' 420 84',
    'C502 84 546 ' + (52 + 62*t) + ' 606 ' + (81 - 29*t),
    'S724 ' + (182 - 180*t) + ' 840 ' + (39 + 51*t),
  ].join(' ');
});

const Ribbon = memo(function Ribbon() {
  const id = useId();
  return (
    <svg className="praxis-ribbon" aria-hidden="true" viewBox="0 0 840 168" fill="none">
      <defs>
        <linearGradient id={id}>
          <stop stopColor="#7194f5" stopOpacity="0" />
          <stop offset=".18" stopColor="#7089ff" stopOpacity=".55" />
          <stop offset=".36" stopColor="#6fb4ff" />
          <stop offset=".46" stopColor="#779aff" stopOpacity="0" />
          <stop offset=".54" stopColor="#99baff" stopOpacity="0" />
          <stop offset=".66" stopColor="#8d9eff" />
          <stop offset=".84" stopColor="#9583ff" stopOpacity=".6" />
          <stop offset="1" stopColor="#837cea" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g stroke={'url(#' + id + ')'} strokeWidth=".7">
        {contours.map((d, i) => <path key={i} d={d} opacity={i % 12 === 0 ? .8 : .34} />)}
      </g>
    </svg>
  );
});

export function ConversationDraftEmptyState({ compactForRemoteControl, className }: {
  compactForRemoteControl?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <div className="praxis-welcome" data-compact={compactForRemoteControl}>
        <div className="praxis-emblem">
          <Ribbon />
          <img width="72" height="72" src="./icon.svg" alt="" draggable={false} />
        </div>
      </div>
    </div>
  );
}
