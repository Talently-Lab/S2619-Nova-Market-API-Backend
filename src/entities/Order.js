export class Order {
  constructor({
    id,
    user_id,
    status,
    total,
    client_full_name,
    city,
    street,
    created_at,
    updated_at,
  } = {}) {
    this.id = id;
    this.user_id = user_id;
    this.status = status;
    this.total = total;
    this.client_full_name = client_full_name;
    this.city = city;
    this.street = street;
    this.created_at = created_at;
    this.updated_at = updated_at;
  }
}
