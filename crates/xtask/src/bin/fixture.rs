use std::{
    io::{Read, Write},
    net::TcpListener,
};
fn main() {
    for s in TcpListener::bind("127.0.0.1:18362")
        .unwrap()
        .incoming()
        .flatten()
    {
        std::thread::spawn(move || {
            let mut s = s;
            let mut buf = [0; 4096];
            let _ = s.read(&mut buf);
            let req = String::from_utf8_lossy(&buf);
            let mut html = include_str!("../../../../tests/fixtures/index.html").to_owned();
            if req.starts_with("GET /protected") {
                html.push_str("<input type=password>");
            }
            let _=write!(s,"HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nCache-Control: no-store\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{}",html.len(),html);
        });
    }
}
