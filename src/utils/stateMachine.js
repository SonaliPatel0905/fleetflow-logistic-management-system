// FleetFlow — Deterministic State Machine
// Enforces valid state transitions for vehicles and drivers

const { ConflictError } = require('./errors');

const STATES = {
    AVAILABLE: 'Available',
    ON_TRIP: 'OnTrip',
    IN_SHOP: 'InShop',
    SUSPENDED: 'Suspended'
};

// Transition map: currentState -> { action -> nextState }
const TRANSITIONS = {
    [STATES.AVAILABLE]: {
        dispatch: STATES.ON_TRIP,
        maintenance_start: STATES.IN_SHOP,
        suspend: STATES.SUSPENDED
    },
    [STATES.ON_TRIP]: {
        trip_complete: STATES.AVAILABLE,
        breakdown: STATES.IN_SHOP
    },
    [STATES.IN_SHOP]: {
        maintenance_complete: STATES.AVAILABLE
    },
    [STATES.SUSPENDED]: {
        reinstate: STATES.AVAILABLE
    }
};

/**
 * Validate and return the next state for a given action.
 * Throws ConflictError if the transition is invalid.
 */
function transition(currentState, action, entityType = 'Entity') {
    const allowed = TRANSITIONS[currentState];
    if (!allowed || !allowed[action]) {
        throw new ConflictError(
            `Invalid state transition: ${entityType} in state '${currentState}' cannot perform '${action}'. ` +
            `Allowed actions: [${allowed ? Object.keys(allowed).join(', ') : 'none'}]`
        );
    }
    return allowed[action];
}

/**
 * Get all valid actions for a given state.
 */
function getValidActions(currentState) {
    return Object.keys(TRANSITIONS[currentState] || {});
}

/**
 * Check if a specific transition is valid without throwing.
 */
function canTransition(currentState, action) {
    const allowed = TRANSITIONS[currentState];
    return !!(allowed && allowed[action]);
}

module.exports = {
    STATES,
    TRANSITIONS,
    transition,
    getValidActions,
    canTransition
};
