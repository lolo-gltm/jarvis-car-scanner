import { chunkPaths, isSafeUserObjectPath, splitStorageEntries } from "./privacy_helpers.ts";

Deno.test("solo admite objetos bajo el prefijo exacto del usuario", () => {
  const uid = "123e4567-e89b-12d3-a456-426614174000";
  if (!isSafeUserObjectPath(uid + "/scan/photo.jpg", uid)) throw new Error("debe aceptar el prefijo propio");
  if (isSafeUserObjectPath("otro-usuario/scan/photo.jpg", uid)) throw new Error("no debe aceptar otro usuario");
  if (isSafeUserObjectPath(uid + "/../otro/photo.jpg", uid)) throw new Error("no debe aceptar traversal");
  if (isSafeUserObjectPath(uid, uid)) throw new Error("no debe aceptar una carpeta como objeto");
});

Deno.test("distingue carpetas y archivos de Storage", () => {
  const result = splitStorageEntries([{ id: null, name: "scan-a" }, { id: "file-id", name: "photo.jpg" }, { id: null, name: ".." }]);
  if (result.folders.join(",") !== "scan-a") throw new Error("carpetas incorrectas");
  if (result.files.join(",") !== "photo.jpg") throw new Error("archivos incorrectos");
});

Deno.test("divide borrados en lotes que nunca superan 1000 objetos", () => {
  const values = Array.from({ length: 2001 }, (_, i) => "p/" + i);
  const batches = chunkPaths(values);
  if (batches.map((batch) => batch.length).join(",") !== "1000,1000,1") throw new Error("lotes incorrectos");
  if (batches.flat().length !== values.length) throw new Error("faltan objetos");
});
