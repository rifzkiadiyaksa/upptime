import us from "./assets/flags/us.svg";
import id from "./assets/flags/id.svg";
import cn from "./assets/flags/cn.svg";
import kr from "./assets/flags/kr.svg";
import th from "./assets/flags/th.svg";
import sa from "./assets/flags/sa.svg";
import sg from "./assets/flags/sg.svg";
const flags: Record<string, string> = { us, id, cn, kr, th, sa, sg };
// Image assets are used because flag emoji are not consistently rendered on Windows.
export function Flag({ country }: { country: string }) {
  return (
    <img
      src={flags[country]}
      alt=""
      aria-hidden="true"
      width="20"
      height="15"
      className="h-4 w-5 shrink-0 object-contain"
    />
  );
}
