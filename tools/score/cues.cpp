// SDK C++ di libossia 2.1.0. Esporta i picchi di score come indirizzi e valori OSC.
#include <ossia-cpp/ossia-cpp98.hpp>
#include <array>
#include <iostream>
#include <cmath>

int main() {
  constexpr std::array<int,19> bpm{124,128,130,133,136,139,142,145,148,151,154,157,160,163,166,170,134,152,174};
  std::array<float,15> peaks{};
  float prev=0;
  for (auto& t:peaks) {
    if (!(std::cin>>t) || !std::isfinite(t) || t<=prev || t>=14) return 1;
    prev=t;
  }
  // Conversione offline dei payload OSC. Nessun dispositivo o porta di rete.
  const char* needle="/volto/ago";
  const char* tempo="/musica/bpm";
  std::cout << "{\"needle\":{\"address\":\"" << needle << "\",\"type\":\",f\",\"seconds\":[";
  for (unsigned i=0;i<peaks.size();++i) {
    opp::value payload(peaks[i]);
    std::cout << (i?",":"") << payload.to_float();
  }
  std::cout << "]},\"music\":{\"address\":\"" << tempo << "\",\"type\":\",i\",\"bpm\":[";
  for (unsigned i=0;i<bpm.size();++i) {
    opp::value payload(bpm[i]);
    std::cout << (i?",":"") << payload.to_int();
  }
  std::cout << "],\"markers\":[0,16,32,48]}}\n";
}
