/**
 * The icons of the planner: one per food-system element, and one per card kind.
 */
import Apple from '@lucide/svelte/icons/apple';
import CalendarRange from '@lucide/svelte/icons/calendar-range';
import CloudLightning from '@lucide/svelte/icons/cloud-lightning';
import Coins from '@lucide/svelte/icons/coins';
import Factory from '@lucide/svelte/icons/factory';
import HandCoins from '@lucide/svelte/icons/hand-coins';
import Layers from '@lucide/svelte/icons/layers';
import Recycle from '@lucide/svelte/icons/recycle';
import Shapes from '@lucide/svelte/icons/shapes';
import Shield from '@lucide/svelte/icons/shield';
import Ship from '@lucide/svelte/icons/ship';
import ShoppingBasket from '@lucide/svelte/icons/shopping-basket';
import Shuffle from '@lucide/svelte/icons/shuffle';
import Sprout from '@lucide/svelte/icons/sprout';
import Store from '@lucide/svelte/icons/store';
import Tractor from '@lucide/svelte/icons/tractor';
import Trees from '@lucide/svelte/icons/trees';
import Truck from '@lucide/svelte/icons/truck';
import Users from '@lucide/svelte/icons/users';
import Utensils from '@lucide/svelte/icons/utensils';
import Warehouse from '@lucide/svelte/icons/warehouse';
import Waypoints from '@lucide/svelte/icons/waypoints';
import Wheat from '@lucide/svelte/icons/wheat';

export { KIND_ICONS } from './card-kinds.js';

export const ELEMENT_ICONS = {
	production: Wheat,
	processing: Factory,
	distribution: Truck,
	retailing_marketing: Store,
	consumption: Utensils,
	waste_management: Recycle,
	availability: Warehouse,
	access: HandCoins,
	utilisation: Apple,
	stability: CalendarRange,
	economic: Coins,
	social: Users,
	environmental: Trees,
	production_supply: Tractor,
	distribution_trade: Ship,
	consumption_demand: ShoppingBasket,
	disturbances: CloudLightning,
	absorptive: Shield,
	adaptive: Shuffle,
	transformative: Sprout,
	connectivity: Waypoints,
	redundancy: Layers,
	diversity: Shapes
};
