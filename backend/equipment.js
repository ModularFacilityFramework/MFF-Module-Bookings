// Which equipment there is, who may use it and whether it is booked are core's to
// say (its equipment groups). This module keeps no people, access list or
// equipment list of its own: everything it knows comes through this function.
module.exports = async function equipmentFor(coreApi, user) {
  // A core older than equipment groups: there is nothing to book.
  if (!coreApi.equipment) return { available: false, isManager: false, equipment: [] };

  // `all` is core's answer for developers and administrators: they see every
  // piece of equipment and may change anyone's booking.
  const { all, equipment } = await coreApi.equipment.forUser(user);
  return {
    available: true,
    isManager: Boolean(all),
    equipment: equipment.map(item => ({
      key: item.key,
      name: item.name,
      bookingNeeded: Boolean(item.bookingNeeded)
    }))
  };
};
