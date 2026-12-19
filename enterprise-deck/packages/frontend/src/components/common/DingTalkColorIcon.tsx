export function DingTalkColorIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox='0 0 32 32'
      fill='none'
      xmlns='http://www.w3.org/2000/svg'
      aria-hidden='true'
      focusable='false'
    >
      <circle cx='16' cy='16' r='16' fill='#1677ff' />
      <text
        x='16'
        y='16.8'
        fill='white'
        fontFamily={
          'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
        }
        fontSize='8.4'
        fontWeight='700'
        textAnchor='middle'
        dominantBaseline='middle'
      >
        ding
      </text>
    </svg>
  );
}
