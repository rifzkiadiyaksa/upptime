// Image assets are used because flag emoji are not consistently rendered on Windows.
export function Flag({ country }: { country: string }) {
  return (
    <img
      src={"./flags/" + country + ".svg"}
      alt=""
      aria-hidden="true"
      width="20"
      height="15"
      className="h-4 w-5 shrink-0 object-contain"
    />
  );
}
