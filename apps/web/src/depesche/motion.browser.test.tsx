import { expect, it, vi } from "vite-plus/test";

import { followSelection } from "./motion";

it("keeps the highlight on the selected item when the items change places", async () => {
  const list = document.createElement("ul");
  list.style.cssText = "position:relative;margin:0;padding:0;list-style:none";
  list.innerHTML = "<li>a</li><li class='on'>b</li><li>c</li>";
  for (const item of list.children) (item as HTMLElement).style.height = "20px";
  document.body.append(list);
  const stop = followSelection(list, ".on");
  const top = () => list.style.getPropertyValue("--dp-sel-y");
  expect(top()).toBe("20px");

  list.append(list.children[0]!);
  await vi.waitFor(() => expect(top()).toBe("0px"));

  list.querySelector(".on")!.classList.remove("on");
  await vi.waitFor(() => expect(list.hasAttribute("data-dp-selected")).toBe(false));
  stop();
  list.remove();
});
