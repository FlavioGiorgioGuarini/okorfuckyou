// Build locally against Infinite's MIT-licensed synthesis module. No runtime plug-ins.
#include <audio/dsp/BlepOscillator.h>

extern "C" void voice(float* output, int length, double rate, int waveform,
                      double frequency, double ratio, double width, double glide,
                      double drift, int sync) {
    BlepOsc::Oscillator master, slave;
    master.Reset(0);
    slave.Reset(.23);
    for(int i=0; i<length+BlepOsc::kLatency; ++i) {
        const double t = i / rate;
        const double hz = frequency * (1.0 + glide*std::exp(-t * 29));
        master.SetFrequency(hz, rate);
        slave.SetFrequency(hz * ratio * (1 + drift * std::sin(35*t)), rate);
        double at = -1;
        if (sync) master.WillWrap(at);
        auto a = master.Step(waveform, width);
        auto b = slave.Step((waveform + 1) % 4, width + .09*std::sin(14*t), at);
        if (i>=BlepOsc::kLatency)
            output[i-BlepOsc::kLatency] = .58f*a + .42f*b;
    }
}
