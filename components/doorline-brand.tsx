export function DoorlineBrand({ light = false }: { light?: boolean }) {
  return <div className={light ? "brand light" : "brand"}>
    <img src="/doorline-logo.png" width={42} height={42} alt="" />
    <span>Doorline</span>
  </div>;
}
