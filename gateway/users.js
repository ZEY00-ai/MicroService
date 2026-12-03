// daftar user untuk belanja
// Yang disimpan adalah hash bcrypt, bukan password aslinya.

export const users = [
  {
    id: 1,
    username: "budi",
    name: "Budi Santoso",
    role: "customer",
    passwordHash:
      "$2b$10$X0ZmjNGKykmZgC8/WR5M4esrKpVtE9KmedwTDACQf2/5yUaPOcjAy",
  },
  {
    id: 2,
    username: "siti",
    name: "Siti Rahma",
    role: "customer",
    passwordHash:
      "$2b$10$0ysdfgOk68ZkH6YKGMEaZOTXdiTEkcpXYgunprngAG4Q0wByEaG0u",
  },
  {
    id: 3,
    username: "admin",
    name: "Admin Toko",
    role: "admin",
    passwordHash:
      "$2b$10$WbIafzo/Z0zC6Lj5TqOZ6.nOpdmwU6jzSVds32onWZHa3TfSoxVMS",
  },
];
export function findUser(username) {
  return users.find((user) => user.username === username);
}
