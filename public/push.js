self.addEventListener("push", (event) => {
  let n = event.data.json().notification;
  if (n)
    event.waitUntil(
      self.registration.showNotification(n.title, { body: n.body }),
    );
});
