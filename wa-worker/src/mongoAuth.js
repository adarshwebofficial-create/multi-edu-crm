import { BufferJSON, initAuthCreds, proto } from "@whiskeysockets/baileys";

/**
 * Custom Baileys AuthState adapter backed by MongoDB.
 * Persists credentials and signal keys per instituteId so sessions survive
 * Render restarts/redeploys without requiring a new QR scan.
 */
export async function useMongoAuthState(collection, instituteId) {
  const readData = async (key) => {
    const doc = await collection.findOne({ instituteId, key });
    if (!doc || !doc.value) return null;
    return JSON.parse(doc.value, BufferJSON.reviver);
  };

  const writeData = async (key, data) => {
    const serialized = JSON.stringify(data, BufferJSON.replacer);
    await collection.updateOne(
      { instituteId, key },
      {
        $set: {
          instituteId,
          key,
          value: serialized,
          updatedAt: new Date(),
        },
      },
      { upsert: true }
    );
  };

  const removeData = async (key) => {
    await collection.deleteOne({ instituteId, key });
  };

  const creds = (await readData("creds")) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const data = {};
          await Promise.all(
            ids.map(async (id) => {
              let value = await readData(`${type}-${id}`);
              if (type === "app-state-sync-key" && value) {
                value = proto.Message.AppStateSyncKeyData.fromObject(value);
              }
              data[id] = value;
            })
          );
          return data;
        },
        set: async (data) => {
          const tasks = [];
          for (const category of Object.keys(data)) {
            for (const id of Object.keys(data[category])) {
              const value = data[category][id];
              const key = `${category}-${id}`;
              if (value) {
                tasks.push(writeData(key, value));
              } else {
                tasks.push(removeData(key));
              }
            }
          }
          await Promise.all(tasks);
        },
      },
    },
    saveCreds: async () => {
      await writeData("creds", creds);
    },
  };
}

/**
 * Remove all stored auth keys for an institute (used on explicit logout/unlinking).
 */
export async function clearMongoAuthState(collection, instituteId) {
  await collection.deleteMany({ instituteId });
}

/**
 * List all instituteIds that have saved WhatsApp credentials.
 */
export async function getSavedInstituteIds(collection) {
  const docs = await collection
    .find({ key: "creds" }, { projection: { instituteId: 1 } })
    .toArray();
  return docs.map((d) => d.instituteId).filter(Boolean);
}
