import { describe, it, expect } from "vitest";
import { signChannel, toPusherChannel } from "@/lib/services/pusher";
describe("pusher", () => {
  it("private channel auth matches Pusher's documented example", () => {
    expect(signChannel("278d425bdf160c739803", "7ad3773142a6692b25b8", "1234.1234", "private-foobar"))
      .toBe("278d425bdf160c739803:58df8b0c36d6982b82c3ecf6b4662e34fe8c25bba48f5369f135bf843651c3a4");
  });
  it("branch rooms are private; customer rooms are public", () => {
    expect(toPusherChannel("branch:abc")).toBe("private-branch-abc");
    expect(toPusherChannel("delivery:tok")).toBe("delivery-tok");
  });
});
