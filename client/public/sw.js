self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : { title: "DueFlow", body: "Reminder" };
  event.waitUntil(self.registration.showNotification(data.title, { body: data.body }));
});
