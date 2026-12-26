/** Builds every shape once, off the main thread, while the terminal intro plays. */
import { type Cloud } from './shapes/cloud';
import { earth, landMap } from './shapes/earth';
import { face, readMesh } from './shapes/face';
import { cap, galaxy, moon, network, planet, satellite, shield } from './shapes/objects';
import type { BuildMessage, BuildRequest, ShapeName } from './shapes/messages';

const scope = self as unknown as {
  postMessage(message: BuildMessage, transfer?: Transferable[]): void;
  onmessage: ((event: MessageEvent<BuildRequest>) => void) | null;
};

const send = (name: ShapeName, cloud: Cloud, seed: number, more: Partial<Extract<BuildMessage, { type: 'shape' }>> = {}): void => {
  const data = cloud.pack(name === 'galaxy' ? 'z' : 'y', seed);
  scope.postMessage({ type: 'shape', name, data, ...more }, [data.position.buffer, data.normal.buffer, data.color.buffer]);
};

/** 420 bright spots along the arms. The page draws them as small twinkling stars. */
const pickSparks = (cloud: Cloud): Float32Array => {
  const picks: number[] = [];
  for (let i = 0; i < cloud.size; i++)
    if (Math.hypot(cloud.p[i * 4], cloud.p[i * 4 + 2]) > 0.12 && cloud.p[i * 4 + 3] > 0.9) picks.push(i);
  const count = Math.min(420, picks.length);
  const out = new Float32Array(count * 3);
  for (let k = 0; k < count; k++) out.set(cloud.p.subarray(picks[Math.floor(((k + 0.5) / count) * picks.length)] * 4).subarray(0, 3), k * 3);
  return out;
};

scope.onmessage = async ({ data: { count, moonCount, meshUrl, landUrl } }) => {
  try {
    const load = async (url: string): Promise<Response> => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url} answered ${response.status}`);
      return response;
    };
    const meshText = load(meshUrl).then((r) => r.text());
    const landJson = load(landUrl).then((r) => r.json());

    const stars = galaxy(count);
    send('galaxy', stars, 101, { sparks: pickSparks(stars) });
    send('earth', earth(count, landMap(await landJson)), 102);
    send('moon', moon(moonCount), 103);
    const { cloud, extras } = face(count, readMesh(await meshText));
    send('face', cloud, 104, { extras });
    send('cap', cap(count), 105);
    send('satellite', satellite(count), 106);
    send('planet', planet(count), 107);
    send('network', network(count), 108);
    send('shield', shield(count), 109);
  } catch (error) {
    scope.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
