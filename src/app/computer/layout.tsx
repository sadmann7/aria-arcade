export default function ComputerLayout({ children }: LayoutProps<"/computer">) {
  return (
    <div className="contents text-base [--color-ring:#7aa7ff]">{children}</div>
  );
}
