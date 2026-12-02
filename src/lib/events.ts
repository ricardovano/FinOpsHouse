import { EventEmitter } from "node:events";

type HouseholdEvent = {
  type:
    | "transaction.created"
    | "transaction.updated"
    | "transaction.deleted"
    | "import.completed"
    | "budget.updated"
    | "goal.updated"
    | "account.updated"
    | "settings.updated";
  message?: string;
  at?: string;
};

const globalForEvents = globalThis as unknown as {
  finopsEmitter?: EventEmitter;
};

const emitter = globalForEvents.finopsEmitter ?? new EventEmitter();
emitter.setMaxListeners(50);
globalForEvents.finopsEmitter = emitter;

function channel(householdId: string) {
  return `household:${householdId}`;
}

export function publishHouseholdEvent(
  householdId: string,
  event: HouseholdEvent,
) {
  emitter.emit(channel(householdId), {
    ...event,
    at: event.at ?? new Date().toISOString(),
  });
}

export function subscribeHouseholdEvents(
  householdId: string,
  listener: (event: HouseholdEvent & { at: string }) => void,
) {
  const handler = (event: HouseholdEvent & { at: string }) => listener(event);
  emitter.on(channel(householdId), handler);
  return () => emitter.off(channel(householdId), handler);
}
